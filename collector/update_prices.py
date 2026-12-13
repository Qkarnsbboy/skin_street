"""Get Steam prices from CSMarketAPI and save them in the prices table.

Needs CSMARKETAPI_KEY in .env. Each skin uses 1 credit. The free plan has 20,000 credits a month.

Usage:
    python collector/update_prices.py             # daily update: the latest days of every skin we follow
    python collector/update_prices.py --add       # also get the full history of new skins in the list
    python collector/update_prices.py --reload    # replace the full history of every skin we follow
    Add --limit 3 to try only the first 3 skins.

We follow the skins in tracked_skins.txt. A skin that is new in the list needs one --add run first.
"""

import argparse
import os
import time
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import requests
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert

from db import Item, Price, PriceUpdate, get_engine
from tracked_skins import check_credit_limit, load_tracked_names

SALES_URL = "https://api.csmarketapi.com/v2/sales/history/aggregate"
STEAM_MARKET = "STEAMCOMMUNITY"

# A daily update asks again for the last few days, because the newest days can arrive late.
OVERLAP_DAYS = 10

# The first day that Steam could have sold a skin. A full history starts here.
FIRST_DAY = date(2013, 8, 1)

# A reload must bring at least this share of the days we already had in the last year.
MIN_SHARE_OF_OLD_DAYS = 0.9

SECONDS_BETWEEN_REQUESTS = 0.2
MAX_TRIES = 4
SECONDS_BEFORE_RETRY = 15

# Stop the run after this many skins in a row fail.
MAX_FAILURES_IN_A_ROW = 10


# One skin's request failed. The message never has the API key in it.
class RequestFailed(Exception):
    pass


# Ask CSMarketAPI for one skin's daily Steam sales, from a first day on.
# The service wants the key in the address, so errors must not show the address.
def fetch_sales(name, first_day):
    params = {
        "key": os.environ["CSMARKETAPI_KEY"],
        "market_hash_name": name,
        "markets": STEAM_MARKET,
        "start": first_day.isoformat(),
        "end": date.today().isoformat(),
    }

    problem = ""
    for attempt in range(1, MAX_TRIES + 1):
        if attempt > 1:
            time.sleep(SECONDS_BEFORE_RETRY)

        try:
            response = requests.get(SALES_URL, params=params, timeout=60)
        except requests.RequestException as error:
            problem = type(error).__name__
            continue

        if response.status_code == 200:
            return response.json()
        # The service does not know this skin.
        if response.status_code == 404:
            return []
        # A wrong key or no credits left. Every other skin would fail too.
        if response.status_code in (401, 402, 403):
            raise SystemExit(f"CSMarketAPI refused the key or the credits ran out ({response.status_code}).")
        problem = f"status {response.status_code}"

    raise RequestFailed(problem)


# Turn the answer into rows for the prices table.
def to_price_rows(item_id, sales_days):
    rows = []
    for sales_day in sales_days:
        day = date.fromisoformat(sales_day["day"])
        # Today is not over yet, so its numbers are not final.
        if day >= date.today():
            continue

        for sale in sales_day["sales"]:
            price = sale["median_price"]
            volume = sale["volume"]
            if sale["market"] != STEAM_MARKET or not price or not volume:
                continue
            rows.append({
                "item_id": item_id,
                "date": day,
                "median_price": round(Decimal(str(price)), 2),
                "volume": int(volume),
            })
    return rows


# Save rows. A day that exists already gets the new values.
def save_rows(connection, rows):
    statement = insert(Price).values(rows)
    statement = statement.on_conflict_do_update(
        index_elements=["item_id", "date"],
        set_={
            "median_price": statement.excluded.median_price,
            "volume": statement.excluded.volume,
        },
    )
    connection.execute(statement)


# The skins in our list that have prices already: { name: (item id, newest day) }.
def load_followed(engine):
    query = (
        select(Item.market_hash_name, Item.id, func.max(Price.date))
        .join(Price, Price.item_id == Item.id)
        .where(Item.market_hash_name.in_(load_tracked_names()))
        .group_by(Item.market_hash_name, Item.id)
        .order_by(Item.market_hash_name)
    )
    followed = {}
    with engine.connect() as connection:
        for name, item_id, newest_day in connection.execute(query):
            followed[name] = (item_id, newest_day)
    return followed


# The skins in our list that have no prices yet: { name: item id }.
def load_new_skins(engine, followed):
    new_skins = {}
    with engine.connect() as connection:
        for name in load_tracked_names():
            if name in followed:
                continue
            query = select(Item.id).where(Item.market_hash_name == name)
            new_skins[name] = connection.execute(query).scalar_one()
    return new_skins


# Count how many days of the last year one skin has in the table.
def count_last_year(connection, item_id):
    year_ago = date.today() - timedelta(days=365)
    query = select(func.count()).where(Price.item_id == item_id, Price.date > year_ago)
    return connection.execute(query).scalar_one()


# Replace all of one skin's prices. Keeps the old prices if the new ones look incomplete.
# Returns a short text that says what happened.
def replace_history(connection, item_id, rows, newest_old_day):
    year_ago = date.today() - timedelta(days=365)
    new_days = 0
    for row in rows:
        # Compare the same period: the last year, up to our newest old day.
        if year_ago < row["date"] <= newest_old_day:
            new_days += 1

    old_days = count_last_year(connection, item_id)
    if not rows or new_days < old_days * MIN_SHARE_OF_OLD_DAYS:
        return f"KEPT OLD: only {new_days} new days for {old_days} old days"

    connection.execute(delete(Price).where(Price.item_id == item_id))
    save_rows(connection, rows)
    return f"replaced, {len(rows)} days"


# Save the time that this run finished. The website shows it.
def save_update_time(engine):
    PriceUpdate.__table__.create(engine, checkfirst=True)
    with engine.begin() as connection:
        connection.execute(insert(PriceUpdate).values(finished_at=datetime.now(timezone.utc)))


# Make the list of work: (name, item id, newest day or None, first day to ask for).
def build_work(engine, add, reload):
    followed = load_followed(engine)
    work = []
    for name, (item_id, newest_day) in followed.items():
        first_day = newest_day - timedelta(days=OVERLAP_DAYS)
        if reload:
            first_day = FIRST_DAY
        work.append((name, item_id, newest_day, first_day))

    if add:
        for name, item_id in load_new_skins(engine, followed).items():
            work.append((name, item_id, None, FIRST_DAY))
    return work


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--add", action="store_true")
    parser.add_argument("--reload", action="store_true")
    parser.add_argument("--limit", type=int)
    options = parser.parse_args()

    if not os.environ.get("CSMARKETAPI_KEY"):
        raise SystemExit("CSMARKETAPI_KEY is empty. Put your CSMarketAPI key in .env.")

    # Never ask for more skins than the free plan allows.
    check_credit_limit()

    engine = get_engine()
    work = build_work(engine, options.add, options.reload)
    if options.limit:
        work = work[:options.limit]

    failed = []
    failures_in_a_row = 0
    for number, (name, item_id, newest_day, first_day) in enumerate(work, start=1):
        time.sleep(SECONDS_BETWEEN_REQUESTS)
        label = f"[{number}/{len(work)}] {name}"

        try:
            rows = to_price_rows(item_id, fetch_sales(name, first_day))
        except RequestFailed as problem:
            print(f"{label}: FAILED ({problem})", flush=True)
            failed.append(name)
            failures_in_a_row += 1
            if failures_in_a_row >= MAX_FAILURES_IN_A_ROW:
                raise SystemExit("Too many failures in a row. Stopped.")
            continue
        failures_in_a_row = 0

        # Each skin is saved by itself, so a run that stops halfway does no harm.
        with engine.begin() as connection:
            if options.reload and newest_day is not None:
                result = replace_history(connection, item_id, rows, newest_day)
            elif rows:
                save_rows(connection, rows)
                result = f"saved, {len(rows)} days"
            else:
                result = "no sales"
        print(f"{label}: {result}", flush=True)

    print(f"DONE: {len(work) - len(failed)} of {len(work)} skins worked", flush=True)

    # A test run with --limit does not count as an update.
    if not options.limit and len(failed) < len(work):
        save_update_time(engine)

    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
