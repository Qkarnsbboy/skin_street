"""Skin Street API. The website gets all its data from here.

Run it from the project folder:
    .venv/bin/uvicorn api.main:app --reload --port 8001

Then open http://localhost:8001/docs to see and try every endpoint.
"""

import math
import os
import sys
from datetime import timedelta
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select, text
from sqlalchemy.exc import ProgrammingError

# Let this file use the collector and model folders.
PROJECT_FOLDER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_FOLDER / "collector"))
sys.path.insert(0, str(PROJECT_FOLDER / "model"))

from api.remember import remember  # noqa: E402
from db import PriceUpdate, get_engine  # noqa: E402
from popular_skins import get_popular_item_names  # noqa: E402
from tracked_skins import load_tracked_names  # noqa: E402
from market_index import (  # noqa: E402
    average_daily_sales,
    average_volatility,
    build_index,
    build_weighted_index,
    change_over_days,
    load_member_prices,
    load_price_table,
    volatility_history,
)
from options import (  # noqa: E402
    EXPIRY_DAYS,
    RATE,
    build_chain,
    has_enough_data,
    historical_volatility,
    load_prices,
)

# Settings for the item list.
DEFAULT_PAGE_SIZE = 15
HOT_WINDOW_DAYS = 7
RANGE_DAYS = {"7D": 7, "30D": 30, "90D": 90, "365D": 365}

# The categories that the website can filter by.
CATEGORIES = ["Rifles", "Snipers", "Pistols", "SMGs", "Heavy", "Knives", "Gloves"]

app = FastAPI(title="Skin Street API")

# Which websites may call this API. Online, the ALLOWED_ORIGINS setting has the site's address.
# Use commas for more than one.
allowed_origins = []
for origin in os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(","):
    allowed_origins.append(origin.strip())

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["GET"],
    allow_headers=["*"],
)

engine = get_engine()


# Run one SQL query and return the rows as a list of dictionaries.
def run_query(sql, params=None):
    with engine.connect() as connection:
        result = connection.execute(text(sql), params or {})
        rows = []
        for row in result.mappings():
            rows.append(dict(row))
        return rows


# The market day: the newest day that most skins have a price for.
# The price service updates each skin on a different day, so the newest days are only partly filled.
# A day counts when it has at least 80% of the prices of the fullest recent day.
# Only the skins in collector/tracked_skins.txt count. The table also has old prices of other skins.
MARKET_DAY_SQL = """
    select max(date) as day
    from (
        select date, count(*) as skins, max(count(*)) over () as most_skins
        from prices
        where date > (select max(date) from prices) - 14
          and item_id in (select id from items where market_hash_name = any(cast(:tracked_names as text[])))
        group by date
    ) as recent_days
    where skins >= most_skins * 0.8
"""


# The newest day that the market numbers may use.
def market_day():
    return run_query(MARKET_DAY_SQL, {"tracked_names": load_tracked_names()})[0]["day"]


# Get one item's details, or answer "404 Not Found".
# A skin that we do not follow is also "not found", because its prices are old.
def get_item_or_404(item_id):
    rows = run_query(
        """
        select id, market_hash_name, weapon, skin, wear, stattrak, souvenir,
               rarity, collection, category, image_url
        from items
        where id = :item_id
        """,
        {"item_id": item_id},
    )
    if not rows or rows[0]["market_hash_name"] not in load_tracked_names():
        raise HTTPException(status_code=404, detail="Item not found")
    return rows[0]


# The skins we follow, with filters, a sort order, and pages.
#   :tracked_names  the skins we follow, from collector/tracked_skins.txt
#   :category    only this category, or '' for all
#   :search      only names that contain this text, or '' for all
#   :min_price   only items whose latest price is at least this
#   :only_names  only these market names (the popular list), or an empty list for all
#   :min_sales   only items with at least this many sales in the last 7 days
# "Recent" means the last 100 days before the market day.
# volatility uses the same rule as the model: 90 days of 7-day log returns, times √(365 / 7).
ITEM_LIST_SQL = """
    with newest as (
        """ + MARKET_DAY_SQL + """
    ),
    recent as (
        select p.item_id, p.date, p.median_price, p.volume,
               row_number() over (partition by p.item_id order by p.date desc) as day_number,
               lag(p.median_price, 7) over (partition by p.item_id order by p.date) as price_7_rows_before
        from prices p, newest
        where p.date > newest.day - 100
          and p.item_id in (select id from items where market_hash_name = any(cast(:tracked_names as text[])))
    ),
    latest_price as (
        select item_id, date, median_price from recent where day_number = 1
    ),
    previous_price as (
        select item_id, median_price from recent where day_number = 2
    ),
    hot as (
        select r.item_id, sum(r.volume) as sales_7d
        from recent r, newest
        where r.date > newest.day - :hot_days and r.date <= newest.day
        group by r.item_id
    ),
    volatility as (
        select item_id,
               stddev_samp(ln(median_price / price_7_rows_before)) * sqrt(365.0 / 7) as volatility
        from recent
        where day_number <= 90 and price_7_rows_before > 0
        group by item_id
    )
    select i.id, i.market_hash_name, i.weapon, i.skin, i.wear, i.rarity, i.category, i.image_url,
           lp.median_price as price, lp.date as price_date,
           coalesce(hot.sales_7d, 0) as sales_7d,
           round((lp.median_price - pp.median_price) / pp.median_price * 100, 2) as change_1d_pct,
           round(v.volatility, 4) as volatility
    from latest_price lp
    join items i on i.id = lp.item_id
    left join previous_price pp on pp.item_id = lp.item_id
    left join hot on hot.item_id = lp.item_id
    left join volatility v on v.item_id = lp.item_id
    where lp.median_price >= :min_price
      and coalesce(hot.sales_7d, 0) >= :min_sales
      and (:category = '' or i.category = :category)
      and (:search = '' or i.market_hash_name ilike '%' || :search || '%')
      and (cardinality(cast(:only_names as text[])) = 0
           or i.market_hash_name = any(cast(:only_names as text[])))
"""

# The sort orders, written as SQL. Each one ends with the item id, so ties keep a fixed order.
SORT_ORDERS = {
    "hot": "sales_7d desc, id",
    "price_desc": "price desc, id",
    "price_asc": "price asc, id",
    "move": "abs(coalesce(change_1d_pct, 0)) desc, id",      # biggest 1-day moves, up or down
    "gainers": "change_1d_pct desc nulls last, id",           # biggest 1-day rises first
    "losers": "change_1d_pct asc nulls last, id",             # biggest 1-day falls first
    "volatility_desc": "volatility desc nulls last, id",
    "volatility_asc": "volatility asc nulls last, id",
    "dollar_volume": "price * sales_7d desc, id",            # most dollars traded in 7 days
}


# Health check: tells you that the API runs.
@app.get("/")
def home():
    return {"status": "ok", "docs": "/docs"}


# When the newest prices came in. It has no @remember, so it is never an hour late.
@app.get("/last-update")
def last_update():
    try:
        with engine.connect() as connection:
            updated_at = connection.execute(select(func.max(PriceUpdate.finished_at))).scalar()
    except ProgrammingError:
        # The table does not exist until the first price update makes it.
        updated_at = None
    return {"updated_at": updated_at}


# The categories, for the filter buttons on the website.
@app.get("/categories")
@remember
def list_categories():
    return {"categories": CATEGORIES}


# Item list, with filters, a sort order, and pages.
#   category:   Rifles, Snipers, Pistols, SMGs, Heavy, Knives, or Gloves. Empty means all.
#   sort:       hot (7-day sales), price_desc, price_asc, move (biggest 1-day move),
#               gainers, losers, volatility_desc, or volatility_asc
#   search:     part of a name, for example "redline"
#   popular:    true to show only the famous skins in collector/popular_skins.txt
#   min_price:  the lowest latest price to show
#   min_sales:  the fewest sales in the last 7 days. Thin items make noisy "movers".
#   page_size:  how many items in one page
@app.get("/items")
@remember
def list_items(
    page: int = Query(1, ge=1),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=100),
    category: str = Query(""),
    sort: str = Query("hot"),
    search: str = Query(""),
    popular: bool = Query(False),
    min_price: float = Query(0, ge=0),
    min_sales: int = Query(0, ge=0),
):
    if category and category not in CATEGORIES:
        raise HTTPException(status_code=400, detail=f"category must be one of {CATEGORIES}")
    if sort not in SORT_ORDERS:
        raise HTTPException(status_code=400, detail=f"sort must be one of {list(SORT_ORDERS)}")

    only_names = []
    if popular:
        only_names = get_popular_item_names()

    # The sort order comes from our own list above, never from the user's text.
    sql = "select * from (" + ITEM_LIST_SQL + ") as listed order by " + SORT_ORDERS[sort]
    all_items = run_query(
        sql,
        {
            "tracked_names": load_tracked_names(),
            "hot_days": HOT_WINDOW_DAYS,
            "category": category,
            "search": search.strip(),
            "min_price": min_price,
            "min_sales": min_sales,
            "only_names": only_names,
        },
    )

    total_pages = max(1, math.ceil(len(all_items) / page_size))
    start = (page - 1) * page_size
    page_items = all_items[start:start + page_size]

    # Give each item its place in the list.
    for offset, item in enumerate(page_items):
        item["rank"] = start + offset + 1

    return {
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "total_items": len(all_items),
        "items": page_items,
    }


# The members of the Skin Street 100: the hottest 100 skins at $10 or more.
INDEX_MEMBER_COUNT = 100
INDEX_MIN_PRICE = 10
INDEX_HISTORY_DAYS = 365


# The ids of the first `limit` items in a sorted list.
# sort: a key of SORT_ORDERS. min_price: the lowest latest price. category: "" for all.
def ranked_item_ids(sort, min_price, limit, category=""):
    sql = "select id from (" + ITEM_LIST_SQL + ") as listed order by " + SORT_ORDERS[sort]
    rows = run_query(
        sql,
        {
            "tracked_names": load_tracked_names(),
            "hot_days": HOT_WINDOW_DAYS,
            "category": category,
            "search": "",
            "min_price": min_price,
            "min_sales": 0,
            "only_names": [],
        },
    )
    item_ids = []
    for row in rows[:limit]:
        item_ids.append(row["id"])
    return item_ids


# The members of the Skin Street 100: the hottest skins at $10 or more.
# category: only skins of this category, or "" for the whole market.
def index_member_ids(category=""):
    return ranked_item_ids("hot", INDEX_MIN_PRICE, INDEX_MEMBER_COUNT, category)


# The three market indexes, like the S&P 500, the Dow, and the Nasdaq Composite.
INDEXES = {
    "ss100": {
        "name": "Skin Street 100",
        "about": "The 100 most traded skins at $10 or more. Each skin counts the same.",
    },
    "ss30": {
        "name": "Skin Street 30",
        "about": "The 30 skins with the most dollars traded. Price-weighted, like the Dow.",
    },
    "composite": {
        "name": "Skin Composite",
        "about": "All skins on this site, weighted by price × average daily sales, like the Nasdaq Composite.",
    },
}
BLUE_CHIP_COUNT = 30
ALL_ITEMS_LIMIT = 100000


# Build one index's daily points for the last year.
def index_points(index_key, first_day):
    if index_key == "ss30":
        member_ids = ranked_item_ids("dollar_volume", INDEX_MIN_PRICE, BLUE_CHIP_COUNT)
        price_table = load_price_table(engine, member_ids, first_day, market_day())
        # Price-weighted: every skin has the same weight, so expensive skins move the index more.
        weights = {}
        for item_id in member_ids:
            weights[item_id] = 1
        return member_ids, build_weighted_index(price_table, weights)

    if index_key == "composite":
        member_ids = ranked_item_ids("hot", 0, ALL_ITEMS_LIMIT)
        price_table = load_price_table(engine, member_ids, first_day, market_day())
        # Weighted by average daily sales, so price × sales works like a company's market value.
        weights = average_daily_sales(engine, member_ids, first_day)
        return member_ids, build_weighted_index(price_table, weights)

    # The Skin Street 100: equal weight.
    member_ids = index_member_ids()
    price_table = load_price_table(engine, member_ids, first_day, market_day())
    return member_ids, build_index(price_table)


# One market index: its daily values, and its 1-day and 7-day change.
# name: ss100 (Skin Street 100), ss30 (Skin Street 30), or composite (Skin Composite).
# Each index starts at 1,000 one year ago. range only picks how much of the year to send.
@app.get("/index")
@remember
def market_index(name: str = Query("ss100"), range: str = Query("365D")):
    if name not in INDEXES:
        raise HTTPException(status_code=400, detail=f"name must be one of {list(INDEXES)}")
    if range not in RANGE_DAYS:
        raise HTTPException(status_code=400, detail=f"range must be one of {list(RANGE_DAYS)}")

    newest_day = market_day()
    first_day = newest_day - timedelta(days=INDEX_HISTORY_DAYS)
    member_ids, points = index_points(name, first_day)

    return {
        "key": name,
        "name": INDEXES[name]["name"],
        "about": INDEXES[name]["about"],
        "members": len(member_ids),
        "value": points[-1]["value"],
        "date": points[-1]["date"],
        "change_1d_pct": change_over_days(points, 1),
        "change_7d_pct": change_over_days(points, 7),
        "range": range,
        "points": points[-RANGE_DAYS[range]:],
    }


# The Skin VIX is compared with its value this many days before.
VIX_COMPARE_DAYS = 30


# Market breadth and the Skin VIX, for the Home page.
#   breadth: how many index members went up, down, or stayed flat on the latest day
#   vix: the average 90-day volatility of the index members, now and 30 days before
@app.get("/market-stats")
@remember
def market_stats():
    members = run_query(
        "select * from (" + ITEM_LIST_SQL + ") as listed order by " + SORT_ORDERS["hot"]
        + " limit " + str(INDEX_MEMBER_COUNT),
        {
            "tracked_names": load_tracked_names(),
            "hot_days": HOT_WINDOW_DAYS,
            "category": "",
            "search": "",
            "min_price": INDEX_MIN_PRICE,
            "min_sales": 0,
            "only_names": [],
        },
    )

    # Count the members that went up, down, or stayed flat.
    up = 0
    down = 0
    flat = 0
    for member in members:
        change = member["change_1d_pct"]
        if change is None or change == 0:
            flat += 1
        elif change > 0:
            up += 1
        else:
            down += 1

    # The Skin VIX now, and 30 days before.
    newest_day = market_day()
    compare_day = newest_day - timedelta(days=VIX_COMPARE_DAYS)
    member_ids = []
    for member in members:
        member_ids.append(member["id"])
    member_prices = load_member_prices(engine, member_ids, newest_day - timedelta(days=200), newest_day)
    vix_now = average_volatility(member_prices, newest_day, historical_volatility)
    vix_before = average_volatility(member_prices, compare_day, historical_volatility)

    vix_change_points = None
    if vix_now is not None and vix_before is not None:
        vix_change_points = round((vix_now - vix_before) * 100, 1)

    return {
        "date": newest_day,
        "breadth": {"up": up, "down": down, "flat": flat, "total": len(members)},
        "vix": {
            "value_pct": round(vix_now * 100, 1) if vix_now is not None else None,
            "before_pct": round(vix_before * 100, 1) if vix_before is not None else None,
            "change_points": vix_change_points,
            "compare_days": VIX_COMPARE_DAYS,
        },
    }


# The Skin VIX for each day of the last year, for its chart.
# It loads extra days first, because each member needs 97 prices before its first volatility.
@app.get("/vix")
@remember
def vix_history(range: str = Query("365D")):
    if range not in RANGE_DAYS:
        raise HTTPException(status_code=400, detail=f"range must be one of {list(RANGE_DAYS)}")

    newest_day = market_day()
    first_day = newest_day - timedelta(days=INDEX_HISTORY_DAYS + 200)

    member_prices = load_member_prices(engine, index_member_ids(), first_day, newest_day)
    points = volatility_history(member_prices)

    # Keep only the last year, then the asked range.
    year_start = newest_day - timedelta(days=INDEX_HISTORY_DAYS - 1)
    year_points = []
    for point in points:
        if point["date"] >= year_start:
            year_points.append(point)

    return {"name": "Skin VIX", "range": range, "points": year_points[-RANGE_DAYS[range]:]}


# Days of history in the small chart next to each sector.
SECTOR_SPARK_DAYS = 30


# One index for each category ("sector"), built the same way as the Skin Street 100.
# Each sector uses its hottest skins at $10 or more, up to 100.
@app.get("/sectors")
@remember
def market_sectors():
    newest_day = market_day()
    first_day = newest_day - timedelta(days=INDEX_HISTORY_DAYS)

    # Find each sector's members first, then load all their prices at once.
    members_by_category = {}
    all_member_ids = []
    for category in CATEGORIES:
        member_ids = index_member_ids(category)
        members_by_category[category] = member_ids
        all_member_ids.extend(member_ids)
    price_table = load_price_table(engine, all_member_ids, first_day, newest_day)

    sectors = []
    for category in CATEGORIES:
        member_ids = members_by_category[category]
        if not member_ids:
            continue

        # This sector's columns of the price table.
        points = build_index(price_table[member_ids])
        sectors.append({
            "category": category,
            "members": len(member_ids),
            "value": points[-1]["value"],
            "change_1d_pct": change_over_days(points, 1),
            "change_7d_pct": change_over_days(points, 7),
            "change_30d_pct": change_over_days(points, 30),
            "change_1y_pct": change_over_days(points, len(points) - 1),
            "spark": [point["value"] for point in points[-SECTOR_SPARK_DAYS:]],
        })

    return {"date": newest_day, "sectors": sectors}


# Item page: details and the latest price of one item.
@app.get("/items/{item_id}")
@remember
def item_details(item_id: int):
    item = get_item_or_404(item_id)

    latest = run_query(
        """
        select date, median_price, volume
        from prices
        where item_id = :item_id
        order by date desc
        limit 1
        """,
        {"item_id": item_id},
    )
    item["latest_price"] = latest[0] if latest else None
    return item


# Price chart: daily prices of one item for 7D, 30D, 90D, or 365D.
@app.get("/items/{item_id}/prices")
@remember
def item_prices(item_id: int, range: str = Query("30D")):
    if range not in RANGE_DAYS:
        raise HTTPException(status_code=400, detail=f"range must be one of {list(RANGE_DAYS)}")
    get_item_or_404(item_id)

    # Count back from this item's newest day, so the chart is never empty.
    points = run_query(
        """
        select date, median_price, volume
        from prices
        where item_id = :item_id
          and date > (select max(date) from prices where item_id = :item_id) - :days
        order by date
        """,
        {"item_id": item_id, "days": RANGE_DAYS[range]},
    )
    return {"item_id": item_id, "range": range, "points": points}


# All the daily prices of one item, from its first day. Some items go back to 2013.
# It has no @remember, because these long answers would fill the server's memory.
@app.get("/items/{item_id}/prices/all")
def all_item_prices(item_id: int):
    get_item_or_404(item_id)
    points = run_query(
        """
        select date, median_price, volume
        from prices
        where item_id = :item_id
        order by date
        """,
        {"item_id": item_id},
    )
    return {"item_id": item_id, "range": "ALL", "points": points}


# Options chain: calls and puts for one expiry, in straddle view.
# strikes: how many round-number strikes to show around the spot (15 by default).
@app.get("/items/{item_id}/options")
@remember
def item_options(item_id: int, expiry: int = Query(30), strikes: int = Query(15, ge=1, le=41)):
    if expiry not in EXPIRY_DAYS:
        raise HTTPException(status_code=400, detail=f"expiry must be one of {EXPIRY_DAYS}")
    item = get_item_or_404(item_id)

    prices = load_prices(item["market_hash_name"])
    enough, reason = has_enough_data(prices)
    volatility = 0.0
    if enough:
        volatility = historical_volatility(prices)
        if not volatility > 0:
            enough = False
            reason = "The price did not move, so volatility is 0"

    # Items that fail the rules show "Not enough data" (spec section 3.5).
    if not enough:
        return {
            "item_id": item_id,
            "expiry_days": expiry,
            "enough_data": False,
            "message": "Not enough data",
            "reason": reason,
        }

    spot = float(prices["median_price"].iloc[-1])
    chain = build_chain(spot, volatility, expiry, strikes)
    return {
        "item_id": item_id,
        "expiry_days": expiry,
        "expiries_available": EXPIRY_DAYS,
        "enough_data": True,
        "spot": spot,
        "spot_date": prices["date"].iloc[-1].date(),
        "volatility": round(volatility, 4),
        "rate": RATE,
        "rows": chain.to_dict(orient="records"),
    }
