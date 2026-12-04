"""Fill the items table with CS2 skins from the ByMykel CSGO-API.

Usage:
    python collector/load_items.py --preview   # print sample rows, no database needed
    python collector/load_items.py             # save all rows to the database
"""

import json
import sys
from pathlib import Path

import requests

BASE_URL = "https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en"
CACHE_DIR = Path(__file__).parent / "cache"

# One entry for each market item: each wear, StatTrak, and Souvenir version.
# This file has weapon skins, knives, and gloves. No cases, keys, or stickers.
SKINS_FILE = "skins_not_grouped.json"

# Each collection lists the skins in it. We use it to find a skin's collection.
COLLECTIONS_FILE = "collections.json"

# ByMykel puts these under "Rifles". We show them as their own category.
SNIPER_WEAPONS = {"AWP", "SSG 08", "SCAR-20", "G3SG1"}

# How many rows to save in one insert.
BATCH_SIZE = 1000


# Download a ByMykel file once, then read it from the local cache after that.
def load_json(file_name):
    cache_path = CACHE_DIR / file_name

    if not cache_path.exists():
        print(f"Downloading {file_name} ...")
        CACHE_DIR.mkdir(exist_ok=True)
        response = requests.get(f"{BASE_URL}/{file_name}", timeout=300)
        response.raise_for_status()

        # Save with indents, so a person can read the file in an editor.
        with open(cache_path, "w", encoding="utf-8") as file:
            json.dump(response.json(), file, indent=2, ensure_ascii=False)

    with open(cache_path, encoding="utf-8") as file:
        return json.load(file)


# Make a lookup from skin id to collection name, for example "The Phoenix Collection".
def build_collection_lookup(collections):
    collection_by_skin_id = {}
    for collection in collections:
        for skin in collection["contains"]:
            # Keep the first collection if a skin is in more than one.
            if skin["id"] not in collection_by_skin_id:
                collection_by_skin_id[skin["id"]] = collection["name"]
    return collection_by_skin_id


# Read the "name" field from a nested object, or None if the object is missing.
def name_of(value):
    if value is None:
        return None
    return value.get("name")


# The category of one entry: Rifles, Snipers, Pistols, SMGs, Heavy, Knives, Gloves, or Equipment.
def category_of(entry):
    weapon = name_of(entry.get("weapon"))
    if weapon in SNIPER_WEAPONS:
        return "Snipers"
    return name_of(entry.get("category"))


# Turn one ByMykel entry into one row for the items table.
def to_item_row(entry, collection_by_skin_id):
    return {
        "market_hash_name": entry["market_hash_name"],
        "weapon": name_of(entry.get("weapon")),
        "skin": name_of(entry.get("pattern")),        # None for a plain knife
        "wear": name_of(entry.get("wear")),           # None for a plain knife
        "stattrak": bool(entry.get("stattrak")),
        "souvenir": bool(entry.get("souvenir")),
        "rarity": name_of(entry.get("rarity")),
        "collection": collection_by_skin_id.get(entry["skin_id"]),  # None for knives and gloves
        "image_url": entry.get("image"),
        "category": category_of(entry),
    }


# Build all item rows. Each market_hash_name appears only once.
def build_item_rows():
    skins = load_json(SKINS_FILE)
    collections = load_json(COLLECTIONS_FILE)
    collection_by_skin_id = build_collection_lookup(collections)

    rows_by_name = {}
    for entry in skins:
        name = entry["market_hash_name"]
        # Doppler phases share one market name. We price at market item level,
        # so we keep only the first entry for each name.
        if name in rows_by_name:
            continue
        rows_by_name[name] = to_item_row(entry, collection_by_skin_id)

    return list(rows_by_name.values())


# Print a count and some sample rows, so we can check them by eye.
def print_preview(rows):
    print(f"Item rows: {len(rows)}")

    sample_names = [
        "AK-47 | Redline (Field-Tested)",
        "StatTrak™ AWP | Asiimov (Field-Tested)",
        "★ Karambit | Doppler (Factory New)",
        "★ Sport Gloves | Vice (Minimal Wear)",
        "★ Karambit",
    ]
    for row in rows:
        if row["market_hash_name"] in sample_names:
            print()
            for field, value in row.items():
                print(f"  {field:17} {value}")


# Save the rows to the items table. New names are added, old names are updated.
def save_rows(rows):
    # Import here, so --preview works without a database.
    from sqlalchemy.dialects.postgresql import insert

    from db import Item, get_engine

    engine = get_engine()
    with engine.begin() as connection:
        # Postgres limits how many values one insert can hold, so save in batches.
        for start in range(0, len(rows), BATCH_SIZE):
            batch = rows[start:start + BATCH_SIZE]
            connection.execute(build_upsert(insert, Item, batch))
    print(f"Saved {len(rows)} items to the database.")


# Build one insert for a batch of rows. If a name exists already, update its fields.
def build_upsert(insert, Item, batch):
    statement = insert(Item).values(batch)

    update_fields = {}
    for field in batch[0]:
        if field != "market_hash_name":
            update_fields[field] = statement.excluded[field]

    return statement.on_conflict_do_update(
        index_elements=["market_hash_name"],
        set_=update_fields,
    )


def main():
    rows = build_item_rows()
    if "--preview" in sys.argv:
        print_preview(rows)
    else:
        save_rows(rows)


if __name__ == "__main__":
    main()
