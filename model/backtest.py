"""A simple backtest of the options model.

On many past dates, we price an at-the-money option (strike = spot) with the model.
Then we look at what the price did next, and compare:
- the model's price of the option, and
- what the option really paid at expiry.

If the model is good, the two are close on average.
"""

import math

import pandas as pd
from sqlalchemy import text

from options import DAYS_PER_YEAR, black_scholes, get_engine, historical_volatility

# How far back to test, and how often.
BACKTEST_YEARS = 2
TEST_EVERY_DAYS = 7
MIN_DAYS_BEFORE_TEST = 100        # enough history for a 90-day volatility


# Load the daily prices of every item that has prices.
# Returns {item name: table with date and median_price}.
def load_all_prices():
    query = text("""
        select i.market_hash_name as name, p.date, p.median_price
        from prices p
        join items i on i.id = p.item_id
        order by i.market_hash_name, p.date
    """)
    engine = get_engine()
    with engine.connect() as connection:
        all_prices = pd.read_sql(query, connection)

    all_prices["date"] = pd.to_datetime(all_prices["date"])
    all_prices["median_price"] = all_prices["median_price"].astype(float)

    prices_by_name = {}
    for name, item_prices in all_prices.groupby("name"):
        prices_by_name[name] = fill_missing_days(item_prices)
    return prices_by_name


# Make one row for every calendar day. A day with no sales keeps the last price.
def fill_missing_days(item_prices):
    daily = item_prices.set_index("date")["median_price"].asfreq("D").ffill()
    return daily.reset_index()


# Test one item on many past dates. Returns one row per test date.
def backtest_item(prices, expiry_days, step_days):
    last_day = prices["date"].iloc[-1]
    first_test_day = last_day - pd.Timedelta(days=365 * BACKTEST_YEARS)

    results = []
    last_test_index = len(prices) - expiry_days - 1
    for index in range(MIN_DAYS_BEFORE_TEST, last_test_index + 1, TEST_EVERY_DAYS):
        if prices["date"].iloc[index] < first_test_day:
            continue

        # Use only the prices up to the test day, as we would have on that day.
        history = prices.iloc[:index + 1]
        volatility = historical_volatility(history, step_days=step_days)

        # Skip days where the price did not move at all, so volatility is 0.
        if not volatility > 0:
            continue

        spot = prices["median_price"].iloc[index]
        price_at_expiry = prices["median_price"].iloc[index + expiry_days]

        # Price an at-the-money call and put.
        model_call, _ = black_scholes(spot, spot, expiry_days, volatility, "call")
        model_put, _ = black_scholes(spot, spot, expiry_days, volatility, "put")

        # What the options really paid at expiry.
        real_call = max(price_at_expiry - spot, 0)
        real_put = max(spot - price_at_expiry, 0)

        # Was the real move inside the model's normal range (one standard deviation)?
        move = math.log(price_at_expiry / spot)
        normal_range = volatility * math.sqrt(expiry_days / DAYS_PER_YEAR)

        results.append({
            "model_call_pct": model_call / spot,
            "real_call_pct": real_call / spot,
            "model_put_pct": model_put / spot,
            "real_put_pct": real_put / spot,
            "inside_normal_range": abs(move) <= normal_range,
        })
    return results


# Test all items, and give the averages.
def backtest_all(prices_by_name, expiry_days=30, step_days=7):
    all_results = []
    for prices in prices_by_name.values():
        all_results.extend(backtest_item(prices, expiry_days, step_days))

    table = pd.DataFrame(all_results)
    return {
        "tests": len(table),
        "model_call_pct": table["model_call_pct"].mean(),
        "real_call_pct": table["real_call_pct"].mean(),
        "model_put_pct": table["model_put_pct"].mean(),
        "real_put_pct": table["real_put_pct"].mean(),
        "inside_normal_range_pct": table["inside_normal_range"].mean(),
    }
