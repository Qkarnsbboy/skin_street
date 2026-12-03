"""Read the list of popular skins, and find their market items.

The list is in popular_skins.txt. Each line is a skin such as "AK-47 | Redline".
Each skin has one market item for each wear, for example "AK-47 | Redline (Field-Tested)".

Usage:
    python collector/popular_skins.py    # print all market items in the list
"""

from pathlib import Path

from sqlalchemy import text

from db import get_engine

LIST_FILE = Path(__file__).parent / "popular_skins.txt"


# Read the skin names from the list file. Skip empty lines and comments.
def load_popular_skins():
    skins = []
    for line in LIST_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line == "" or line.startswith("#"):
            continue
        skins.append(line)
    return skins


# Find the market item names for every wear of every popular skin.
# StatTrak and Souvenir versions are not included.
def get_popular_item_names():
    query = text("""
        select market_hash_name
        from items
        where market_hash_name like :pattern
          and stattrak = false
          and souvenir = false
        order by market_hash_name
    """)

    names = []
    engine = get_engine()
    with engine.connect() as connection:
        for skin in load_popular_skins():
            # The wear comes after the skin name, for example " (Field-Tested)".
            result = connection.execute(query, {"pattern": skin + " (%"})
            names.extend(result.scalars())
    return names


def main():
    names = get_popular_item_names()
    for name in names:
        print(name)
    print(f"{len(load_popular_skins())} skins, {len(names)} market items")


if __name__ == "__main__":
    main()
