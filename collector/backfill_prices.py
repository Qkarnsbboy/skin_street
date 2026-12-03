"""Backfill daily prices from Steam Market price history.

Needs STEAM_LOGIN_SECURE (your Steam cookie) in .env. Run this only on your laptop.

Usage:
    python collector/backfill_prices.py --preview "AK-47 | Redline (Field-Tested)"
    python collector/backfill_prices.py "AK-47 | Redline (Field-Tested)" "AWP | Asiimov (Field-Tested)"
    python collector/backfill_prices.py --top 300    # the 300 most traded items
    python collector/backfill_prices.py --top 300 --min-price 10   # only items at $10 or more
    python collector/backfill_prices.py --popular    # every wear of the skins in popular_skins.txt

Items that already have prices are skipped, so a run can stop and start again.
"""

import os
import sys
import time
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

import requests
from dotenv import load_dotenv

# Read the Steam cookie from the .env file.
load_dotenv()

PRICE_HISTORY_URL = "https://steamcommunity.com/market/pricehistory/"
CS2_APP_ID = 730

# Wait this many seconds between Steam requests, so Steam does not block us.
SECONDS_BETWEEN_REQUESTS = 4

# If Steam says "too many requests", wait this long, then try again.
SECONDS_TO_WAIT_WHEN_BLOCKED = 60
MAX_TRIES = 5


# Ask Steam for the full price history of one item.
# Steam returns a list of [date text, median price, volume].
def fetch_price_history(market_hash_name):
    cookie = os.environ.get("STEAM_LOGIN_SECURE", "")
    if not cookie:
        raise SystemExit("STEAM_LOGIN_SECURE is empty. Put your Steam cookie in .env.")

    for attempt in range(1, MAX_TRIES + 1):
        response = requests.get(
            PRICE_HISTORY_URL,
            params={"appid": CS2_APP_ID, "market_hash_name": market_hash_name},
            cookies={"steamLoginSecure": cookie},
            timeout=30,
        )

        # 429 means "too many requests". Wait longer each time, then try again.
        if response.status_code == 429:
            wait_seconds = SECONDS_TO_WAIT_WHEN_BLOCKED * attempt
            print(f"  Steam is busy (429). Waiting {wait_seconds} seconds ...")
            time.sleep(wait_seconds)
            continue
        break

    if response.status_code == 400:
        raise SystemExit("Steam said 400. The cookie is probably wrong or expired.")
    response.raise_for_status()

    data = response.json()
    if not data.get("success"):
        return [], ""
    return data.get("prices", []), data.get("price_prefix", "")


# Steam writes dates like "Nov 29 2013 01: +0". Keep only the day.
def parse_day(date_text):
    day_text = date_text[:11]          # "Nov 29 2013"
    return datetime.strptime(day_text, "%b %d %Y").date()


# Steam gives one point per day for old dates, but one point per hour for recent dates.
# Join the points into one row per day. The day's price is the volume-weighted
# average of the points, which is close to the true daily median.
def group_by_day(points):
    totals_by_day = {}
    for date_text, price, volume_text in points:
        day = parse_day(date_text)
        volume = int(volume_text)
        if day not in totals_by_day:
            totals_by_day[day] = {"price_x_volume": Decimal(0), "volume": 0}
        totals_by_day[day]["price_x_volume"] += Decimal(str(price)) * volume
        totals_by_day[day]["volume"] += volume

    rows = []
    for day in sorted(totals_by_day):
        totals = totals_by_day[day]
        if totals["volume"] == 0:
            continue
        median_price = totals["price_x_volume"] / totals["volume"]
        rows.append({
            "date": day,
            "median_price": median_price.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
            "volume": totals["volume"],
        })
    return rows


# Print a short summary of one item's daily prices.
def print_preview(market_hash_name, rows, price_prefix):
    print(f"{market_hash_name}: {len(rows)} days")
    if not rows:
        print("  No price history. The item may not exist on the market.")
        return

    print(f"  Currency prefix: {price_prefix}")
    print(f"  First day: {rows[0]['date']}   Last day: {rows[-1]['date']}")
    print("  Last 7 days:")
    for row in rows[-7:]:
        print(f"    {row['date']}   {price_prefix}{row['median_price']}   volume {row['volume']}")


# Find the item's id in the items table.
def find_item_id(connection, market_hash_name):
    from sqlalchemy import select

    from db import Item

    result = connection.execute(
        select(Item.id).where(Item.market_hash_name == market_hash_name)
    )
    return result.scalar_one_or_none()


# Save one item's daily rows. A day that exists already gets the new values.
def save_prices(connection, item_id, rows):
    from sqlalchemy.dialects.postgresql import insert

    from db import Price

    for row in rows:
        row["item_id"] = item_id

    statement = insert(Price).values(rows)
    statement = statement.on_conflict_do_update(
        index_elements=["item_id", "date"],
        set_={
            "median_price": statement.excluded.median_price,
            "volume": statement.excluded.volume,
        },
    )
    connection.execute(statement)


# Get the names of all items that already have prices.
def load_names_with_prices(engine):
    from sqlalchemy import text

    query = text("""
        select distinct i.market_hash_name
        from prices p
        join items i on i.id = p.item_id
    """)
    with engine.connect() as connection:
        return set(connection.execute(query).scalars())


# Get and save the price history for each item name, one at a time.
def backfill(names):
    from db import get_engine

    engine = get_engine()
    names_with_prices = load_names_with_prices(engine)

    for index, name in enumerate(names):
        print(f"[{index + 1}/{len(names)}] ", end="")

        # The backfill is one time only, so skip items that we already have.
        if name in names_with_prices:
            print(f"Skipped (already has prices): {name}")
            continue

        time.sleep(SECONDS_BETWEEN_REQUESTS)
        points, price_prefix = fetch_price_history(name)
        rows = group_by_day(points)

        with engine.begin() as connection:
            item_id = find_item_id(connection, name)
            if item_id is None:
                print(f"Skipped (not in items table): {name}")
                continue
            if not rows:
                print(f"Skipped (no price history): {name}")
                continue
            save_prices(connection, item_id, rows)

        print(f"Saved {len(rows)} days: {name}")


def main():
    arguments = sys.argv[1:]
    preview = "--preview" in arguments

    # "--popular" means: use the skins in popular_skins.txt.
    if "--popular" in arguments:
        from popular_skins import get_popular_item_names

        names = get_popular_item_names()

    # "--top 300" means: use the 300 most traded items.
    elif "--top" in arguments:
        from top_items import get_top_names

        count = int(arguments[arguments.index("--top") + 1])
        min_price = 0
        if "--min-price" in arguments:
            min_price = float(arguments[arguments.index("--min-price") + 1])
        names = get_top_names(count, min_price)
    else:
        names = []
        for argument in arguments:
            if argument != "--preview":
                names.append(argument)

    if not names:
        raise SystemExit(__doc__)

    if preview:
        for index, name in enumerate(names):
            if index > 0:
                time.sleep(SECONDS_BETWEEN_REQUESTS)
            points, price_prefix = fetch_price_history(name)
            print_preview(name, group_by_day(points), price_prefix)
    else:
        backfill(names)


if __name__ == "__main__":
    main()
