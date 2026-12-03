"""Black-Scholes options model for Skin Street.

The model uses only the daily prices in the prices table:
- Spot price (S): the latest daily median price.
- Volatility (sigma): 90-day historical volatility of 7-day log returns.
- Rate (r): 0, because Steam wallet money earns no interest.
"""

import math
import sys
from pathlib import Path

import pandas as pd
from scipy.stats import norm
from sqlalchemy import text

# Let this file use db.py from the collector folder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "collector"))
from db import get_engine  # noqa: E402

# Settings from the spec (section 3.5).
RATE = 0.0
DAYS_PER_YEAR = 365                       # skins trade every day
VOLATILITY_WINDOW_DAYS = 90
RETURN_STEP_DAYS = 7                      # compare prices 7 days apart
STRIKE_STEPS = [-0.20, -0.10, -0.05, 0.05, 0.10, 0.20]
EXPIRY_DAYS = [7, 30, 90]

# Keep 4 decimals, so cheap items (under $1) still show useful prices.
# The website rounds the numbers for display.
PRICE_DECIMALS = 4

# Rules for "enough data" (spec section 3.5).
MIN_HISTORY_DAYS = 90
MIN_AVERAGE_DAILY_SALES = 10
SALES_WINDOW_DAYS = 30


# Load the daily prices of one item, oldest first.
# Returns a table with the columns: date, median_price, volume.
def load_prices(market_hash_name):
    query = text("""
        select p.date, p.median_price, p.volume
        from prices p
        join items i on i.id = p.item_id
        where i.market_hash_name = :name
        order by p.date
    """)
    engine = get_engine()
    with engine.connect() as connection:
        prices = pd.read_sql(query, connection, params={"name": market_hash_name})

    prices["date"] = pd.to_datetime(prices["date"])
    prices["median_price"] = prices["median_price"].astype(float)
    return prices


# Check the spec's rules: enough history, and enough sales each day.
# Returns (True, "") or (False, reason).
def has_enough_data(prices):
    if len(prices) < MIN_HISTORY_DAYS + 1:
        return False, f"Only {len(prices)} days of history"

    last_day = prices["date"].iloc[-1]
    window_start = last_day - pd.Timedelta(days=SALES_WINDOW_DAYS)
    recent = prices[prices["date"] > window_start]
    average_sales = recent["volume"].sum() / SALES_WINDOW_DAYS
    if average_sales < MIN_AVERAGE_DAILY_SALES:
        return False, f"Only {average_sales:.1f} sales a day"

    return True, ""


# Yearly volatility from the last 90 days of 7-day log returns.
# 7-day log return = ln(today's price / the price 7 days before).
# We use 7-day changes, not 1-day changes, because the daily median bounces
# between the bid and the ask. Over 7 days, that noise mostly cancels out.
# step_days can be set to 1 to compare with the old 1-day method.
def historical_volatility(prices, window_days=VOLATILITY_WINDOW_DAYS, step_days=RETURN_STEP_DAYS):
    recent_prices = prices["median_price"].iloc[-(window_days + step_days):]
    price_ratios = recent_prices / recent_prices.shift(step_days)
    log_returns = price_ratios.dropna().apply(math.log)

    # Scale the volatility of one step up to one year.
    step_volatility = log_returns.std()
    steps_per_year = DAYS_PER_YEAR / step_days
    return step_volatility * math.sqrt(steps_per_year)


# Black-Scholes price and delta for one European option.
# spot: price now, strike: agreed price, days: days to expiry,
# volatility: yearly sigma, kind: "call" or "put".
def black_scholes(spot, strike, days, volatility, kind, rate=RATE):
    years = days / DAYS_PER_YEAR
    sigma_root_t = volatility * math.sqrt(years)

    d1 = (math.log(spot / strike) + (rate + volatility ** 2 / 2) * years) / sigma_root_t
    d2 = d1 - sigma_root_t
    discount = math.exp(-rate * years)

    if kind == "call":
        price = spot * norm.cdf(d1) - strike * discount * norm.cdf(d2)
        delta = norm.cdf(d1)
    else:
        price = strike * discount * norm.cdf(-d2) - spot * norm.cdf(-d1)
        delta = norm.cdf(d1) - 1

    return price, delta


# Build the chain for one expiry, in straddle view:
# one row per strike, with the call on the left and the put on the right.
def build_chain(spot, volatility, days):
    rows = []
    for step in STRIKE_STEPS:
        strike = round(spot * (1 + step), PRICE_DECIMALS)
        call_price, call_delta = black_scholes(spot, strike, days, volatility, "call")
        put_price, put_delta = black_scholes(spot, strike, days, volatility, "put")
        rows.append({
            "call_price": round(call_price, PRICE_DECIMALS),
            "call_delta": round(call_delta, 2),
            "strike": strike,
            "strike_vs_spot": f"{step:+.0%}",
            "put_price": round(put_price, PRICE_DECIMALS),
            "put_delta": round(put_delta, 2),
        })
    return pd.DataFrame(rows)


# Build the chain for every expiry. Returns {days: chain table}.
def build_all_chains(spot, volatility):
    chains = {}
    for days in EXPIRY_DAYS:
        chains[days] = build_chain(spot, volatility, days)
    return chains
