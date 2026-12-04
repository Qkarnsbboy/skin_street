"""Skin Street API. The website gets all its data from here.

Run it from the project folder:
    .venv/bin/uvicorn api.main:app --reload --port 8001

Then open http://localhost:8001/docs to see and try every endpoint.
"""

import math
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

# Let this file use the collector and model folders.
PROJECT_FOLDER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_FOLDER / "collector"))
sys.path.insert(0, str(PROJECT_FOLDER / "model"))

from db import get_engine  # noqa: E402
from popular_skins import get_popular_item_names  # noqa: E402
from options import (  # noqa: E402
    EXPIRY_DAYS,
    RATE,
    build_chain,
    has_enough_data,
    historical_volatility,
    load_prices,
)

# Settings from the spec (section 4.1).
TOP_ITEM_COUNT = 100
ITEMS_PER_PAGE = 10
HOT_WINDOW_DAYS = 7
RANGE_DAYS = {"7D": 7, "30D": 30, "90D": 90, "365D": 365}

# Skip cheap items in the "hot" list. Options on a $0.50 skin are not interesting.
MIN_LIST_PRICE = 10

# The two tabs of the item list.
#   hot:     the top 100 items at $10 or more, by sales in the last 7 days
#   popular: every wear of the famous skins in collector/popular_skins.txt
LIST_NAMES = ["hot", "popular"]

app = FastAPI(title="Skin Street API")

# Let the website on localhost:3000 (Next.js) call this API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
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


# Get one item's details, or answer "404 Not Found".
def get_item_or_404(item_id):
    rows = run_query(
        """
        select id, market_hash_name, weapon, skin, wear, stattrak, souvenir,
               rarity, collection, image_url
        from items
        where id = :item_id
        """,
        {"item_id": item_id},
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Item not found")
    return rows[0]


# Items ranked by sales in the last 7 days, hottest first.
# Only items whose latest price is at least :min_price count.
# If :only_these_names is not empty, only those items count.
# "Last 7 days" counts back from the newest day in the prices table.
TOP_ITEMS_SQL = """
    with newest as (
        select max(date) as day from prices
    ),
    latest_price as (
        select distinct on (item_id) item_id, date, median_price
        from prices
        order by item_id, date desc
    ),
    hot as (
        select p.item_id, sum(p.volume) as sales_7d
        from prices p, newest
        where p.date > newest.day - :hot_days
        group by p.item_id
    )
    select i.id, i.market_hash_name, i.weapon, i.skin, i.wear, i.image_url,
           lp.median_price as price, lp.date as price_date, hot.sales_7d
    from hot
    join items i on i.id = hot.item_id
    join latest_price lp on lp.item_id = hot.item_id
    where lp.median_price >= :min_price
      and (cardinality(cast(:only_these_names as text[])) = 0
           or i.market_hash_name = any(cast(:only_these_names as text[])))
    order by hot.sales_7d desc, i.id
    limit :top_count
"""


# Health check: tells you that the API runs.
@app.get("/")
def home():
    return {"status": "ok", "docs": "/docs"}


# Item list: 10 items per page, hottest first.
# list=hot shows the top 100 at $10 or more. list=popular shows the famous skins.
@app.get("/items")
def list_items(page: int = Query(1, ge=1), list: str = Query("hot")):
    if list not in LIST_NAMES:
        raise HTTPException(status_code=400, detail=f"list must be one of {LIST_NAMES}")

    if list == "popular":
        min_price = 0
        only_these_names = get_popular_item_names()
    else:
        min_price = MIN_LIST_PRICE
        only_these_names = []

    all_items = run_query(
        TOP_ITEMS_SQL,
        {
            "hot_days": HOT_WINDOW_DAYS,
            "top_count": TOP_ITEM_COUNT,
            "min_price": min_price,
            "only_these_names": only_these_names,
        },
    )

    total_pages = math.ceil(len(all_items) / ITEMS_PER_PAGE)
    start = (page - 1) * ITEMS_PER_PAGE
    page_items = all_items[start:start + ITEMS_PER_PAGE]

    # Give each item its rank in the list.
    for offset, item in enumerate(page_items):
        item["rank"] = start + offset + 1

    return {
        "list": list,
        "page": page,
        "total_pages": total_pages,
        "total_items": len(all_items),
        "items": page_items,
    }


# Item page: details and the latest price of one item.
@app.get("/items/{item_id}")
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


# Options chain: calls and puts for one expiry, in straddle view.
# strikes: how many round-number strikes to show around the spot (15 by default).
@app.get("/items/{item_id}/options")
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
