"""A short memory for the API, so it does not compute the same answer again and again.

Prices change once a day, so a few hours old is fine. This keeps the site fast on a small server.
"""

import functools
import time

KEEP_SECONDS = 6 * 60 * 60
MAX_ANSWERS = 500


# Put @remember under an @app.get line. The same question gets the saved answer for 6 hours.
def remember(endpoint):
    answers = {}

    # functools.wraps lets FastAPI still see the endpoint's own inputs.
    @functools.wraps(endpoint)
    def with_memory(**inputs):
        question = tuple(sorted(inputs.items()))

        saved = answers.get(question)
        if saved is not None:
            saved_at, answer = saved
            if time.monotonic() - saved_at < KEEP_SECONDS:
                return answer

        answer = endpoint(**inputs)

        # Start again when the memory is full, so it cannot grow forever.
        if len(answers) >= MAX_ANSWERS:
            answers.clear()
        answers[question] = (time.monotonic(), answer)
        return answer

    return with_memory
