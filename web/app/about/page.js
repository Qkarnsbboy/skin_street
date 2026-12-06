export const metadata = { title: "About · Skin Street" };

// The About page: who made the site, where the prices come from, and how the options model works.
export default function AboutPage() {
  return (
    <main className="page">
      <article className="prose">
        <h1 className="caps">About</h1>

        <p>
          Hey, I&apos;m Quincy - and I built Skin Street as a side project. I have been a CounterStrike fan for many years 
          and was always interested in the skin marketplace. I built SkinStreet as an attempt
          to treat skins like real financial assets: a Yahoo Finance or Bloomberg for CS2. Hope you enjoy!
        </p>
        <p>
          Personal website: <a href="https://quincykarns.com" target="_blank" rel="noreferrer">quincykarns.com</a>
        </p>

        <h2 className="caps">How the Site Works</h2>

        <h3 className="caps">Prices</h3>
        <ul>
          <li>Prices come from Steam Community Market sales, through CSMarketAPI. They run 2 to 4 days behind.</li>
          <li>Each day&apos;s price is the median of that day&apos;s sales.</li>
          <li>Item names, images, and rarities come from the game files.</li>
          <li>Prices are for the market item only. Float, pattern, and stickers are not included.</li>
        </ul>

        <h3 className="caps">Volatility</h3>
        <ul>
          <li>Volatility (σ) shows how much a skin&apos;s price moves in a year.</li>
          <li>We compare prices 7 days apart over the last 90 days, then scale the result to a year.</li>
          <li>We use 7-day changes because the daily median bounces between buyers and sellers. That bounce is noise, not a real move.</li>
        </ul>

        <h3 className="caps">Market numbers</h3>
        <ul>
          <li>The Skin Street 100 follows the 100 most traded skins at $10 or more. It started at 1,000 one year ago, and each skin counts the same.</li>
          <li>The Skin Street 30 follows the 30 skins with the most dollars traded. Like the Dow, it is price-weighted, so expensive skins move it more.</li>
          <li>The Skin Composite follows every skin we have prices for. Like the Nasdaq Composite, bigger markets count more: each skin is weighted by its price and its daily sales.</li>
          <li>Each sector is the same kind of index for one category, for example Knives.</li>
          <li>Breadth counts how many of the 100 skins went up or down on the last day.</li>
          <li>The Skin VIX is the average volatility of the 100 skins. Higher means a wilder market.</li>
        </ul>

        <h3 className="caps">Options</h3>
        <ul>
          <li>Each skin gets calls and puts at 15 strikes, for 7, 30, and 90 days.</li>
          <li>Prices come from the Black-Scholes model, with an interest rate of 0. Steam wallet money earns no interest.</li>
          <li>A skin needs 90 days of history and 10 sales a day. If not, it shows &quot;Not enough data&quot;.</li>
        </ul>

        <h3 className="caps">The columns</h3>
        <dl>
          <dt>Price</dt><dd>The model&apos;s price for the option.</dd>
          <dt>Delta</dt><dd>How much the option moves when the skin moves $1.</dd>
          <dt>Gamma</dt><dd>How much delta changes when the skin moves $1.</dd>
          <dt>Theta</dt><dd>The value the option loses each day.</dd>
          <dt>Vega</dt><dd>The change in value when volatility goes up 1 point.</dd>
          <dt>Breakeven</dt><dd>The skin price where the buyer makes back the cost.</dd>
          <dt>Chance ITM</dt><dd>The model&apos;s chance that the option has value at expiry.</dd>
        </dl>

        <h3 className="caps">Limits</h3>
        <ul>
          <li>These are model prices, not offers. You cannot trade these options.</li>
          <li>The model assumes smooth price moves. Real skin prices can jump, for example after a game update.</li>
          <li>The model ignores the Steam fee.</li>
        </ul>
      </article>
    </main>
  );
}
