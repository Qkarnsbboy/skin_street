"""Read the list of skins that the site follows.

The list is in tracked_skins.txt. Each line is one market item,
such as "AK-47 | Redline (Field-Tested)".

Usage:
    python collector/tracked_skins.py    # count the skins, and the credits they use
"""

from functools import lru_cache
from pathlib import Path

LIST_FILE = Path(__file__).parent / "tracked_skins.txt"

# The free CSMarketAPI plan has 20,000 credits a month. Each skin uses 1 credit a day.
# 600 skins × 31 days = 18,600 credits. The rest is for extra runs.
MAX_TRACKED_SKINS = 600
DAYS_IN_LONGEST_MONTH = 31


# Read the market names from the list file. Skip empty lines, comments, and repeated names.
# lru_cache reads the file once, because the API asks for this list often.
@lru_cache(maxsize=1)
def load_tracked_names():
    names = []
    for line in LIST_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line == "" or line.startswith("#"):
            continue
        if line not in names:
            names.append(line)
    return names


# Stop if the list is too long for the free plan.
def check_credit_limit():
    count = len(load_tracked_names())
    if count > MAX_TRACKED_SKINS:
        raise SystemExit(f"tracked_skins.txt has {count} skins. The most we allow is {MAX_TRACKED_SKINS}.")


def main():
    count = len(load_tracked_names())
    credits = count * DAYS_IN_LONGEST_MONTH
    print(f"{count} skins, at most {credits} credits a month")
    check_credit_limit()


if __name__ == "__main__":
    main()
