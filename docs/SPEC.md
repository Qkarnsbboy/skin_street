# Skin Street — Spec

> Status: Draft
> Last updated: 2026-11-24

---

## 1. Goal

<!-- Write 1 to 3 sentences. Who is it for? What problem does it solve? -->
This website is used for CSGO/Steam hobbyists to look up price data of Steam skins, while also treating them like financial assets. Like Yahoo Finance / Bloomberg for Steam Skins. Extra functionality would include a full-on options chain, historical price data, advanced charting functionality, etc. This is mostly a side project for me but it solves for the lack of advanced price data on the default steam community market.


---

## 2. Requirements

### 2.1 Functional (what a user can do)

<!-- One action per line. Mark each one "must" or "nice". -->

| # | A user can... | Priority |
|---|---------------|----------|
| 1 | View a skin's prices over a time period (7D, 30D, 90D, 365D) | must |
| 2 | View an image of the skin | must |
| 3 | View an options chain, both calls and puts, calculated from past market data | must |
| 4 | Switch between the wear qualities of the same skin | nice |

### 2.2 Non-functional (limits and quality)

<!-- Examples of topics: how fresh the data is, cost, speed, which items it covers. -->

1. Freshness: updated daily (due to rate limiting)
2. Coverage: only CS2 skins: weapons, knives, and gloves. No cases, keys, or stickers. The top 100 items by 30-day volume.
3. Cost: max $20 a month
4. Users: max 100 people probably
5. Speed: charts load <1 second

### 2.3 Out of scope (not now)

<!-- What you will NOT build in the first version. -->

1. Actual marketplace, seeing other people bids - autoupdating order book
2. Other item types: CS2 stickers, cases, and agents, and other games (TF2, Dota 2, etc.)
3. User accounts - AKA saving favorite skins
4. No mobile customized layout
5. Prices for one copy of an item (float, pattern seed, stickers, Doppler phase). Prices are at market item level only.

### 2.4 Open questions

<!-- Things you do not know yet. Add to this list as you go. -->

1. How many features for charting?

---

## 3. Design

### 3.1 Main parts

<!-- List the main parts of the system and what each one does. -->

| Part | What it does | Tool / language |
|------|--------------|-----------------|
| Collector | Pulls prices from external APIs on a schedule, slowly, with retries | Python + `requests`, run daily by a GitHub Actions schedule |
| Database | Stores all price history | PostgreSQL (hosted, e.g. Neon or Supabase; Docker for local dev). Accessed via SQLAlchemy. |
| Pricing | Calculates volatility and the options chain | Python: `numpy`, `scipy`, `pandas` |
| API server | Sends data to the website | FastAPI |
| Website | Shows charts and the options table | Next.js + `lightweight-charts` |

Rule: Only the collector calls external APIs. The website talks only to my API server.

### 3.2 Data flow

<!-- Draw how data moves between the parts. Boxes and arrows are enough. -->

```
┌───────────────┐
│ External APIs │  Steam, Skinport, etc.
└───────┬───────┘
        │ daily pull
        ▼
┌───────────────┐
│ Collector     │  Python job (GitHub Actions, daily)
└───────┬───────┘
        │ write
        ▼
┌───────────────┐
│ Database      │  PostgreSQL
└───────┬───────┘
        │ read
        ▼
┌───────────────┐
│ API server    │  FastAPI + pricing code
└───────┬───────┘
        │ JSON
        ▼
┌───────────────┐
│ Website       │  Next.js
└───────────────┘
```

#### By time: two flows, one shared database

```
 DAILY (batch, runs alone)                 ON REQUEST (when a user visits)

┌───────────────┐                          ┌───────────────┐
│ External APIs │                          │ Website       │
└───────┬───────┘                          └───────────────┘
        │ pull                                     ▲
        ▼                                          │ JSON
┌───────────────┐                          ┌───────┴───────┐
│ Collector     │                          │ API server    │
└───────┬───────┘                          └───────────────┘
        │ write                                    ▲
        ▼                                          │ read
┌──────────────────────────────────────────────────────────┐
│                 Database (shared by both)                │
└──────────────────────────────────────────────────────────┘
```

- **Daily**: Runs once a day. No user is involved.
- **On request**: Runs each time a user loads a page. It only reads.
- **Database**: This is the only part the two flows share. One flow can break and the other still works.

### 3.3 Data I store

<!-- What fields does one record have? -->

**items** (one row for each market item)

| Field | Type | Example |
|-------|------|---------|
| id | integer | 1 |
| market_hash_name | text (unique) | StatTrak™ AK-47 \| Redline (Field-Tested) |
| weapon | text | AK-47 |
| skin | text | Redline |
| wear | text | Field-Tested |
| stattrak | boolean | true |
| souvenir | boolean | false |
| rarity | text | Classified |
| collection | text | The Phoenix Collection |
| image_url | text | https://... |

**prices** (one row for each item, each day. Primary key: `(item_id, date)`)

| Field | Type | Example |
|-------|------|---------|
| item_id | integer | 1 (links to items) |
| date | date | 2026-11-24 |
| median_price | decimal | 12.45 |
| volume | integer | 830 |

### 3.4 Data sources

<!-- Where do the prices come from? What are the limits of each source? -->

| Source | Use | What it gives | Limits | Cost |
|--------|-----|---------------|--------|------|
| Steam Market `pricehistory` | One-time backfill of past prices, run on my laptop (MVP) | Daily median price and volume for the item's whole life. Hourly for recent days. | Needs my Steam login cookie. Unofficial and rate limited. | Free |
| Steam Market `priceoverview` | Daily snapshot, run by GitHub Actions (MVP) | Current lowest price, median price, and 24h volume | No login. Strict rate limits. No history, so I build it one day at a time. | Free |
| ByMykel CSGO-API (GitHub) | Item details for the `items` table (MVP) | Names, wear, rarity, collections, images | No prices | Free |
| Skinport API `sales/history` | Picks which items to backfill: the top 300 by 30-day volume (MVP). Second price source (later) | 24h/7d/30d/90d sales summaries for all items in one request | Tight rate limits. No full daily history. Needs Brotli decompression. | Free |

Not used: Pricempire and SteamApis (paid), and CSFloat (per-copy data, out of scope).

**How prices get in:**

```
┌──────────────────┐   one time    ┌──────────────┐
│ Backfill on my   │ ────────────▶ │              │
│ laptop (cookie)  │  full history │   Database   │
└──────────────────┘               │              │
┌──────────────────┐   each day    │              │
│ GitHub Actions   │ ────────────▶ │              │
│ (public API)     │  1 snapshot   └──────────────┘
└──────────────────┘
```

- The Steam cookie stays on my laptop. It is never stored on a server or in GitHub.
- The daily job uses only public endpoints, so an expired cookie cannot break it.
- I can run the backfill again by hand to fill gaps.

### 3.5 Options pricing model

<!-- How will you price an option? Which inputs? Which assumptions? -->

**Model:** Black-Scholes (European calls and puts). No other model for now.

**Inputs:**

| Input | Value |
|-------|-------|
| Spot price (S) | Latest daily median price from the `prices` table |
| Strike (K) | 15 round-number strikes around spot: 7 below, the nearest one, and 7 above. The step is the round number closest to 2.5% of spot (for example $0.50 for a $28 skin, $2.50 for $93, $10 for $340). |
| Time to expiry (T) | 7, 30, and 90 days |
| Volatility (σ) | 90-day historical volatility from 7-day changes: standard deviation of 7-day log returns (one for each day) × √(365 ÷ 7) |
| Rate (r) | 0 (keep it simple) |

**What "price" means:**
- The price of a skin is the **mid price**: halfway between the highest buy order (bid) and the lowest listing (ask).
- Steam's history does not give the bid or the ask. It gives only the daily median of the sales. So the daily median is our estimate of the mid price.
- Sales happen near the bid or near the ask, so the daily median bounces between them ("bid-ask bounce"). The gap is about 8% for the AK-47 Redline (FT).
- This bounce is noise, not a real price move. With 1-day changes, it doubles the volatility (median item: 85% from 1-day changes, 46% from 7-day changes). Over 7 days, the bounce mostly cancels out.

**Which items get an options chain:**
- At least 10 sales a day on average over the last 30 days.
- At least 90 days of price history.
- Items that fail show the message "Not enough data" in place of the chain.

**Assumptions:**
- Prices move in small, smooth, random steps. Volatility stays constant.
- No jumps. Black-Scholes ignores price gaps from new cases and Valve updates.
- No fees. The Steam fee is ignored.
- No hedging is possible for skins, so prices show as "model price", not a real offer.

**How I will check if it is good:**
- Backtest: price options on past dates, then compare with what the price did next.

**Later (not now):** A Monte Carlo model that resamples real past returns, to include jumps and fat tails.

**Later (site):** A "Show all strikes" button, and more expiries in the chain, so it looks like a full options board. Skin variations on the inspect view (for example, other wears and StatTrak).

---

### 3.6 Market index (Skin Street 100)

- **Members:** the 100 skins with the most sales in the last 7 days, priced at $10 or more (the same skins as the "Hot" sort).
- **Start:** 1,000 points, one year ago.
- **Each day:** the index moves by the average of the members' daily log changes, ln(today ÷ yesterday). Each member has the same weight.
- **Missing days:** a member with no sale that day keeps its last price.
- **Why log changes:** the daily median bounces between bid and ask. A plain average of % changes turns that bounce into a small false gain each day. Log changes cancel the bounce.
- **Known bias:** members are today's hottest skins, chosen after the fact. Skins that dropped out of the market are not in the index.
- **Skin Street 30 (like the Dow):** the 30 skins with the most dollars traded in 7 days (price × sales), at $10 or more. Price-weighted: each day the index moves by sum(today's prices) ÷ sum(yesterday's prices), so expensive skins move it more.
- **Skin Composite (like the Nasdaq Composite):** all skins on the site. Each skin is weighted by its average daily sales over the year, so price × sales acts like a company's market value.
- **Sectors:** the same index for each category, with that category's hottest skins at $10 or more (up to 100).
- **Breadth:** how many of the 100 members went up, down, or stayed flat on the latest day.
- **Skin VIX:** the average 90-day volatility (from 7-day changes) of the 100 members, now and 30 days before.

## 4. Plan

### 4.1 MVP (smallest version that works end to end)

<!-- Describe it in 1 to 3 sentences. -->
The site is hosted online on a public URL. A user opens the site and sees a list with two tabs, 10 items at a time, with the hottest items first (most sales in the last 7 days). The **Hot** tab shows the top 100 items priced at $10 or more. The **Popular** tab shows famous skins that most players know (the list is in `collector/popular_skins.txt`), with all their wears. The user picks one and sees its image and its price chart over 7D, 30D, 90D, and 365D. The user clicks in to see the options chain: calls and puts at 15 round-number strikes around the current price, for 7, 30, and 90 day expiries. The preview on the home page shows only the 6 strikes nearest the price. The user picks the expiry from a menu. The chain shows in straddle view: calls on the left, strikes in the middle, puts on the right. Items without enough history or volume show "Not enough data".


### 4.2 Milestones

<!-- Small steps, in order. Check them off as you go. -->

```
┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐
│ 1. Data  │ ─▶│ 2. Model │ ─▶│ 3. API   │ ─▶│ 4. Site  │ ─▶│ 5. Live  │
└──────────┘   └──────────┘   └──────────┘   └──────────┘   └──────────┘
```

- [x] **Milestone 1: Data.** Local Postgres in Docker. Fill the `items` table from ByMykel. Backfill prices for the top 100.
  - Done when: A query returns a year of daily prices for an AK-47 Redline.
- [x] **Milestone 2: Model.** 90-day volatility and the Black-Scholes chain in a notebook. A simple backtest.
  - Done when: The notebook prints a 6-strike × 3-expiry chain for one item.
- [x] **Milestone 3: API.** FastAPI endpoints for the item list, price history, and options chain.
  - Done when: Each endpoint returns correct JSON in the browser.
- [ ] **Milestone 4: Site.** Next.js pages: the list (10 at a time), the chart, and the straddle chain.
  - Done when: The full MVP flow works on my laptop.
- [ ] **Milestone 5: Live.** Hosted Postgres, hosted API and site, and the daily GitHub Actions job.
  - Done when: The public URL works, and prices update by themselves for 3 days in a row.

**Roadmap (after the site is live):**

- [ ] **Accounts.** Sign in with the account icon in the top bar, and save a watchlist.
- [ ] **Paper trading.** Buy and sell the model options with fake money, and track profit and loss.

---

## 5. Mockups and references

<!--
Put image files in docs/images/.
Embed one like this:  ![Short description](images/file-name.png)
-->

Reference UI screenshots from other sites. They show ideas to copy, not exact designs.

### 5.1 Item list

![Steam Market item listings](images/steam_view_items.png)

*Steam Market: grid of item cards with filters (price, wear, StatTrak™/Souvenir).*
- Take: card layout with image, name, rarity, and price.
- Leave out: per-copy details (pattern, float, stickers). These are out of scope.

### 5.2 Item page

![Steam Market item page](images/steam_view_skin.png)

*Steam Market: item image, name, rarity, collection, and description.*

![Skinport item page](images/skinport_view_skin.png)

*Skinport: large image and a big current price, with the change in %.*
- Take: a big image on the left, and the price and key facts on the right.

### 5.3 Price chart

![Yahoo Finance chart](images/yahoo_finance_charting.png)

*Yahoo Finance: line chart with volume bars, and time-range buttons (1D to All).*
- Take: price plus volume bars, range buttons (7D, 30D, 90D, 365D), and a crosshair that shows the values on hover.

![Steam Market price history](images/steam_view_prices.png)

*Steam Market: median sale price, with a price for each wear in a row above the chart.*
- Take (nice to have): the row of wear prices to switch between wears (2.1 item 4).

![Skinport sales history](images/skinport_view_price_history.png)

*Skinport: a clean median-price chart with 1W to 1Y range buttons.*

### 5.4 Options chain

![Yahoo Finance options chain](images/yahoo_finance_option_chain.png)

*Yahoo Finance: straddle view. Calls on the left, strikes in the middle, puts on the right. In-the-money rows are shaded.*
- Take: the straddle layout and the in-the-money shading.
- Change: show only 6 strikes. Show "model price" in place of bid, ask, and open interest.

---

## 6. Notes and decisions log

<!-- Write down each big decision and why you made it. -->

| Date | Decision | Why |
|------|----------|-----|
| 2026-11-24 | Price at market item level only | Float, pattern, and stickers are too complex for now |
| 2026-11-24 | Use PostgreSQL, not SQLite | The site will be hosted. Many hosts do not keep files on disk. |
| 2026-11-24 | Use Black-Scholes only, with 90-day volatility | Simplest model to build first. Monte Carlo can come later. |
| 2026-11-24 | One-time backfill with the Steam cookie on my laptop, then daily public snapshots on GitHub Actions | Keeps the cookie off the server. The daily job cannot break when the cookie expires. Charts and options work from day one. |
| 2026-11-29 | Include knives and gloves, not only weapon skins | They are popular, and many are in the top 100 by volume. |
| 2026-11-29 | Use Skinport's 30-day volume to pick the 300 items to backfill | Steam's market search API is gone (404). Skinport ranks all items in one request. The site still ranks by Steam's 7-day volume. |
| 2026-11-30 | Compute volatility from 7-day changes, not 1-day changes | The daily median bounces between bid and ask. This noise doubled the volatility. Over 7 days, the noise mostly cancels out. |
| 2026-11-30 | Keep r = 0 | Steam wallet money earns no interest. r has little effect next to the high volatility of skins. |
| 2026-12-03 | List only items priced at $10 or more | Options on very cheap skins (under $1) are not interesting, and their prices round to $0.00. |
| 2026-12-03 | Add a "Popular" tab with a hand-picked list of famous skins | Players know these names. Rare ones (for example, the Dragon Lore) trade too little for an options chain, but their price charts still work. |
| 2026-12-03 | Use 15 round-number strikes, not ±5/10/20% | Real options boards use round strikes, such as $28 or $28.50. 15 strikes looks like a broker's default view. |
| 2026-12-06 | Get all prices from CSMarketAPI, not from Steam directly | Steam refuses our script. CSMarketAPI has the same Steam sales data, needs no Steam cookie, and is free for our size. It runs 2 to 4 days behind. |
| 2026-12-06 | Host on Neon (database), Render (API and site), and GitHub Actions (daily prices) | All three are free to start. |
| 2026-12-04 | Site pages: Home (market overview), Skins (the grid), Watchlist (later), Trading (coming soon), About | Home is like an exchange's front page: index, sectors, movers, heat map. Skins has category, sort, search, and price filters. |
| 2026-12-12 | Follow only 150 famous skins (`collector/tracked_skins.txt`), not 540 | The free CSMarketAPI plan has 20,000 credits a month. 150 skins use at most 4,650. All of them cost $10 or more, and the Skin Street 100 still has 100 members. |
| 2026-12-04 | Skin Street 100 index, equal weight, average of daily log changes | Each skin counts the same. Log changes stop the bid-ask bounce from adding a false gain. |
