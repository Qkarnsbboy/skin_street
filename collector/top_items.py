"""Find the most traded items, using Skinport's public sales summary.

One request gives the sales volume for every CS2 item on Skinport.
We use it only to pick which items to backfill from Steam.

Usage:
    python collector/top_items.py 20     # print the top 20 items
"""

import sys

import requests
from sqlalchemy import select

from db import Item, get_engine

SALES_HISTORY_URL = "https://api.skinport.com/v1/sales/history"
CS2_APP_ID = 730


# Get the sales summary for all CS2 items on Skinport.
# Skinport sends the data Brotli-compressed, so the "brotli" library must be installed.
def fetch_skinport_sales():
    response = requests.get(
        SALES_HISTORY_URL,
        params={"app_id": CS2_APP_ID, "currency": "USD"},
        headers={"Accept-Encoding": "br"},
        timeout=120,
    )
    response.raise_for_status()
    return response.json()


# Get all item names from our items table.
def load_our_item_names():
    engine = get_engine()
    with engine.connect() as connection:
        result = connection.execute(select(Item.market_hash_name))
        return set(result.scalars())


# Read the 30-day sales volume of one Skinport entry. Missing values count as 0.
def volume_30_days(sale):
    summary = sale.get("last_30_days") or {}
    return summary.get("volume") or 0


# Read the 30-day median price of one Skinport entry. Missing values count as 0.
def median_price_30_days(sale):
    summary = sale.get("last_30_days") or {}
    return summary.get("median") or 0


# Return the names of the top items by 30-day volume.
# Only items in our items table count, so cases, keys, and stickers drop out.
# Items with a 30-day median price below min_price are left out.
def get_top_names(count, min_price=0):
    sales = fetch_skinport_sales()
    our_names = load_our_item_names()

    our_sales = []
    for sale in sales:
        if sale["market_hash_name"] not in our_names:
            continue
        if median_price_30_days(sale) < min_price:
            continue
        our_sales.append(sale)

    our_sales.sort(key=volume_30_days, reverse=True)

    top_names = []
    for sale in our_sales[:count]:
        top_names.append(sale["market_hash_name"])
    return top_names


def main():
    count = 20
    if len(sys.argv) > 1:
        count = int(sys.argv[1])

    for rank, name in enumerate(get_top_names(count), start=1):
        print(f"{rank:4}. {name}")


if __name__ == "__main__":
    main()
