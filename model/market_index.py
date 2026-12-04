"""The Skin Street 100: one number for the whole skin market, like the S&P 500.

How it works:
- Members: the 100 skins with the most sales in the last 7 days, priced at $10 or more.
- Start: 1,000 points, one year ago.
- Each day, each member's change is ln(today's price / yesterday's price).
  The index moves by the average of these changes (equal weight).
- A member with no sale on a day keeps its last price.

Why the average of log changes (a "geometric" average):
the daily median bounces between bid and ask. With a plain average of % changes,
that bounce adds a small false gain every day, and over a year it adds up.
With log changes, an up-bounce and the next down-bounce cancel out exactly.
"""

import math

import pandas as pd
from sqlalchemy import text

START_VALUE = 1000.0


# Load the daily prices of these items, from this date on.
# Returns a table: one row per day, one column per item. Missing days are filled with the last price.
def load_price_table(engine, item_ids, first_day):
    query = text("""
        select item_id, date, median_price
        from prices
        where item_id = any(:item_ids) and date >= :first_day
        order by date
    """)
    with engine.connect() as connection:
        prices = pd.read_sql(query, connection, params={"item_ids": item_ids, "first_day": first_day})

    prices["median_price"] = prices["median_price"].astype(float)
    table = prices.pivot(index="date", columns="item_id", values="median_price")

    # One row for every calendar day. A day with no sale keeps the last price.
    table.index = pd.to_datetime(table.index)
    table = table.asfreq("D").ffill()
    return table


# Build the index from a price table. Returns a list of { date, value }.
def build_index(price_table):
    # Each member's daily log change. It is empty (NaN) before the member's first price.
    log_changes = (price_table / price_table.shift(1)).apply(lambda column: column.map(math.log))

    points = []
    value = START_VALUE
    for day, changes in log_changes.iterrows():
        known_changes = changes.dropna()

        # The first day, or a day where no member has a change, keeps the same value.
        if len(known_changes) > 0:
            average_change = known_changes.mean()
            value = value * math.exp(average_change)

        points.append({"date": day.date(), "value": round(value, 2), "members": int(len(known_changes))})
    return points


# Build a weighted index from a price table, like the Dow or the Nasdaq. Returns a list of { date, value }.
# quantities: { item_id: weight }. Each day, the index moves by
#   sum(weight × today's price) / sum(weight × yesterday's price),
# over the members that have a price on both days.
#   - All weights 1: a price-weighted index, like the Dow. Expensive skins count more.
#   - Weight = average daily sales: like a market-value index, like the Nasdaq Composite.
# A sum of prices does not have the bid-ask bounce problem of an average of % changes,
# because the bounce goes up and down in the same sum.
def build_weighted_index(price_table, quantities):
    points = []
    value = START_VALUE
    previous_row = None

    for day, row in price_table.iterrows():
        members_today = 0
        if previous_row is not None:
            sum_today = 0.0
            sum_before = 0.0
            for item_id in price_table.columns:
                price_today = row[item_id]
                price_before = previous_row[item_id]
                # Skip members with no price yet on one of the two days.
                if pd.isna(price_today) or pd.isna(price_before):
                    continue
                weight = quantities.get(item_id, 0)
                sum_today += weight * price_today
                sum_before += weight * price_before
                members_today += 1
            if sum_before > 0:
                value = value * sum_today / sum_before

        points.append({"date": day.date(), "value": round(value, 2), "members": members_today})
        previous_row = row
    return points


# The average daily sales of each item, from this date on. Returns { item_id: average sales }.
def average_daily_sales(engine, item_ids, first_day):
    query = text("""
        select item_id, avg(volume) as average_sales
        from prices
        where item_id = any(:item_ids) and date >= :first_day
        group by item_id
    """)
    with engine.connect() as connection:
        rows = connection.execute(query, {"item_ids": item_ids, "first_day": first_day}).mappings()
        averages = {}
        for row in rows:
            averages[row["item_id"]] = float(row["average_sales"])
        return averages


# The change in percent from N days before the last day to the last day.
def change_over_days(points, days):
    if len(points) <= days:
        return None
    last = points[-1]["value"]
    before = points[-1 - days]["value"]
    return round((last - before) / before * 100, 2)


# ---------- Skin VIX: the average volatility of the index members ----------

# A member needs this many daily prices before the day, for a 90-day volatility from 7-day changes.
MIN_ROWS_FOR_VOLATILITY = 97


# Load the members' daily prices (only days with sales, no filling), from this date on.
def load_member_prices(engine, item_ids, first_day):
    query = text("""
        select item_id, date, median_price
        from prices
        where item_id = any(:item_ids) and date >= :first_day
        order by item_id, date
    """)
    with engine.connect() as connection:
        prices = pd.read_sql(query, connection, params={"item_ids": item_ids, "first_day": first_day})
    prices["median_price"] = prices["median_price"].astype(float)
    return prices


# The average volatility of the members on one day, using only prices up to that day.
# It uses the same volatility rule as the options model.
# volatility_function: the model's historical_volatility function.
def average_volatility(member_prices, as_of_day, volatility_function):
    volatilities = []
    for item_id, item_prices in member_prices.groupby("item_id"):
        known = item_prices[item_prices["date"] <= as_of_day]
        if len(known) < MIN_ROWS_FOR_VOLATILITY:
            continue
        volatility = volatility_function(known)
        if volatility > 0:
            volatilities.append(volatility)

    if not volatilities:
        return None
    return sum(volatilities) / len(volatilities)


# The Skin VIX for every day: the members' average volatility on each calendar day.
# It uses the same rule as the options model: the standard deviation of the last 90
# 7-day log changes, times √(365 / 7). A member counts from its 97th price on.
def volatility_history(member_prices, step_days=7, window=90):
    per_member = {}
    for item_id, item_prices in member_prices.groupby("item_id"):
        prices = item_prices.set_index("date")["median_price"]
        log_prices = prices.map(math.log)

        # 7-day log changes, then their rolling standard deviation over 90 changes.
        changes = log_prices - log_prices.shift(step_days)
        rolling_std = changes.rolling(window, min_periods=window).std()
        per_member[item_id] = rolling_std * math.sqrt(365 / step_days)

    table = pd.DataFrame(per_member)

    # One row for every calendar day. A day with no sale keeps the last volatility.
    table.index = pd.to_datetime(table.index)
    table = table.sort_index().asfreq("D").ffill()

    # The average over the members that have a volatility on that day.
    average = table.mean(axis=1, skipna=True).dropna()

    points = []
    for day, value in average.items():
        points.append({"date": day.date(), "value_pct": round(value * 100, 2)})
    return points
