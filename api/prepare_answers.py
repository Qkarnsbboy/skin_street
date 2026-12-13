"""Prepare the API's slow answers ahead of time, and save them in the database.

It runs every morning, after the new prices are in.

Usage, from the project folder:
    python -m api.prepare_answers
"""

from fastapi.encoders import jsonable_encoder
from sqlalchemy import delete, insert

from api.main import INDEXES, SORT_ORDERS, list_items, market_index, market_sectors, market_stats, vix_history
from api.remember import question_text
from db import SavedAnswer, get_engine


# The inputs of one item list. They must match what the website asks for (web/lib/marketQuery.js).
def list_inputs(sort, page_size, min_sales=0):
    return {
        "page": 1,
        "page_size": page_size,
        "category": "",
        "sort": sort,
        "search": "",
        "popular": False,
        "min_price": 10,
        "min_sales": min_sales,
    }


# Items per page on the Skins page. It must match MARKET_PAGE_SIZE in web/lib/marketQuery.js.
SKINS_PAGE_SIZE = 12


# Every question to prepare: (endpoint, inputs).
def build_questions():
    questions = [
        (market_stats, {}),
        (market_sectors, {}),
        (vix_history, {"range": "365D"}),
    ]
    for name in INDEXES:
        questions.append((market_index, {"name": name, "range": "365D"}))

    # The Home page: movers, heat map, and ticker tape.
    questions.append((list_items, list_inputs("gainers", 10, min_sales=70)))
    questions.append((list_items, list_inputs("losers", 10, min_sales=70)))
    questions.append((list_items, list_inputs("hot", 10)))
    questions.append((list_items, list_inputs("hot", 100)))
    questions.append((list_items, list_inputs("hot", 30)))

    # The first page of the Skins page, for each sort.
    for sort in SORT_ORDERS:
        questions.append((list_items, list_inputs(sort, SKINS_PAGE_SIZE)))
    return questions


def main():
    engine = get_engine()
    SavedAnswer.__table__.create(engine, checkfirst=True)

    # Compute everything first.
    rows = []
    for endpoint, inputs in build_questions():
        # __wrapped__ is the endpoint without its memory, so the answer is always new.
        answer = endpoint.__wrapped__(**inputs)
        rows.append({"question": question_text(endpoint, inputs), "answer": jsonable_encoder(answer)})

    # Then swap all answers at once, so the site never sees a mix of old and new.
    with engine.begin() as connection:
        connection.execute(delete(SavedAnswer))
        connection.execute(insert(SavedAnswer), rows)
    print(f"Prepared {len(rows)} answers.")


if __name__ == "__main__":
    main()
