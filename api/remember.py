"""Saved answers for the API, so it does not compute the same answer again and again.

The API looks for an answer in three places:
1. In memory: an answer from the last hour.
2. In the saved_answers table: the slow answers, prepared every morning by prepare_answers.py.
3. If it is in neither, the API computes it.
"""

import functools
import json
import time

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from db import SavedAnswer, get_engine

KEEP_SECONDS = 60 * 60
MAX_ANSWERS = 500


# Write a question as text, for example: market_index {"name": "ss30", "range": "365D"}
def question_text(endpoint, inputs):
    clean_inputs = {}
    for name, value in inputs.items():
        # 10 and 10.0 are the same question.
        if isinstance(value, float) and value.is_integer():
            value = int(value)
        clean_inputs[name] = value
    return endpoint.__name__ + " " + json.dumps(clean_inputs, sort_keys=True)


# Look for a prepared answer in the database. Returns None if there is none.
def find_prepared(question):
    try:
        with get_engine().connect() as connection:
            query = select(SavedAnswer.answer).where(SavedAnswer.question == question)
            return connection.execute(query).scalar_one_or_none()
    except SQLAlchemyError:
        # For example, the table does not exist yet. The API computes the answer instead.
        return None


# Put @remember under an @app.get line.
def remember(endpoint):
    answers = {}

    # functools.wraps lets FastAPI still see the endpoint's own inputs.
    @functools.wraps(endpoint)
    def with_memory(**inputs):
        question = question_text(endpoint, inputs)

        saved = answers.get(question)
        if saved is not None:
            saved_at, answer = saved
            if time.monotonic() - saved_at < KEEP_SECONDS:
                return answer

        answer = find_prepared(question)
        if answer is None:
            answer = endpoint(**inputs)

        # Start again when the memory is full, so it cannot grow forever.
        if len(answers) >= MAX_ANSWERS:
            answers.clear()
        answers[question] = (time.monotonic(), answer)
        return answer

    return with_memory
