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

# Strikes are round numbers, like on a real options board.
# The step between strikes is the "nice" number closest to 2.5% of the spot price.
STRIKE_STEP_TARGET = 0.025
NICE_STEPS = [0.05, 0.10, 0.25, 0.50, 1, 2.5, 5, 10, 25, 50, 100, 250, 500, 1000]
DEFAULT_STRIKE_COUNT = 15                 # 7 below the spot, the nearest one, 7 above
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


# The other Greeks, and the model's chance that each option ends in the money.
#   gamma: how much delta changes for each $1 move in the skin
#   theta: the value an option loses each day (call and put are equal when rate = 0)
#   vega: the change in value when volatility goes up by 1 point (for example 69% to 70%)
#   chance_itm: the model's chance that the option has value at expiry
def greeks(spot, strike, days, volatility, rate=RATE):
    years = days / DAYS_PER_YEAR
    sigma_root_t = volatility * math.sqrt(years)

    d1 = (math.log(spot / strike) + (rate + volatility ** 2 / 2) * years) / sigma_root_t
    d2 = d1 - sigma_root_t
    discount = math.exp(-rate * years)

    gamma = norm.pdf(d1) / (spot * sigma_root_t)
    vega = spot * norm.pdf(d1) * math.sqrt(years) / 100

    # Theta per year, then per day.
    time_decay = -spot * norm.pdf(d1) * volatility / (2 * math.sqrt(years))
    call_theta = (time_decay - rate * strike * discount * norm.cdf(d2)) / DAYS_PER_YEAR
    put_theta = (time_decay + rate * strike * discount * norm.cdf(-d2)) / DAYS_PER_YEAR

    return {
        "gamma": gamma,
        "vega": vega,
        "call_theta": call_theta,
        "put_theta": put_theta,
        "call_chance_itm": norm.cdf(d2),
        "put_chance_itm": norm.cdf(-d2),
    }


# Pick the step between strikes: the nice number closest to 2.5% of the spot.
# For example: $27.83 gives $0.50, $93 gives $2.50, $340 gives $10.
def strike_step(spot):
    target = spot * STRIKE_STEP_TARGET
    best_step = NICE_STEPS[0]
    best_distance = abs(math.log(best_step / target))
    for step in NICE_STEPS:
        # Compare on a log scale, so $0.50 and $1 are judged fairly.
        distance = abs(math.log(step / target))
        if distance < best_distance:
            best_step = step
            best_distance = distance
    return best_step


# List the round-number strikes around the spot, lowest first.
# The middle strike is the one closest to the spot.
def strike_list(spot, count=DEFAULT_STRIKE_COUNT):
    step = strike_step(spot)
    middle = round(spot / step) * step
    half = count // 2

    strikes = []
    for offset in range(-half, half + 1):
        strike = round(middle + offset * step, 2)
        # A strike must be above zero.
        if strike > 0:
            strikes.append(strike)
    return strikes


# Build the chain for one expiry, in straddle view:
# one row per strike, with the call on the left and the put on the right.
def build_chain(spot, volatility, days, strike_count=DEFAULT_STRIKE_COUNT):
    rows = []
    for strike in strike_list(spot, strike_count):
        call_price, call_delta = black_scholes(spot, strike, days, volatility, "call")
        put_price, put_delta = black_scholes(spot, strike, days, volatility, "put")
        more = greeks(spot, strike, days, volatility)

        rows.append({
            # Calls
            "call_price": round(call_price, PRICE_DECIMALS),
            "call_delta": round(call_delta, 2),
            "call_theta": round(more["call_theta"], PRICE_DECIMALS),
            "call_breakeven": round(strike + call_price, PRICE_DECIMALS),
            "call_chance_itm": round(more["call_chance_itm"], 3),
            # The strike, and the Greeks that are the same for the call and the put
            "strike": strike,
            "gamma": round(more["gamma"], 4),
            "vega": round(more["vega"], PRICE_DECIMALS),
            # Puts
            "put_price": round(put_price, PRICE_DECIMALS),
            "put_delta": round(put_delta, 2),
            "put_theta": round(more["put_theta"], PRICE_DECIMALS),
            "put_breakeven": round(strike - put_price, PRICE_DECIMALS),
            "put_chance_itm": round(more["put_chance_itm"], 3),
        })
    return pd.DataFrame(rows)


# Build the chain for every expiry. Returns {days: chain table}.
def build_all_chains(spot, volatility):
    chains = {}
    for days in EXPIRY_DAYS:
        chains[days] = build_chain(spot, volatility, days)
    return chains
