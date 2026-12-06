import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { getIndex, getItems } from "@/lib/api";
import { money, shortLabel } from "@/lib/format";
import { DEFAULT_FILTERS, filtersToApi, inspectHref } from "@/lib/marketQuery";

// How many skins scroll by.
const TICKER_SIZE = 30;

// The skins in the tape: the hottest skins at $10 or more.
const TICKER_FILTERS = { ...DEFAULT_FILTERS, sort: "hot" };

// A change in percent with an arrow, for example "▲ 2.3%".
function ChangeText({ percent }) {
  if (percent === null || percent === undefined) {
    return <span className="dim">–</span>;
  }
  const number = Number(percent);
  const isUp = number >= 0;
  return (
    <span className={isUp ? "up" : "down"}>
      {isUp ? "▲" : "▼"} {Math.abs(number).toFixed(1)}%
    </span>
  );
}

// The line of prices that scrolls under the top bar, like on an exchange.
// It shows the Skin Street 100, then the hottest skins.
export default async function TickerTape() {
  // Always load fresh prices, also on pages that are otherwise built ahead of time.
  noStore();

  // If the API is down, leave the tape out instead of breaking the page.
  let index;
  let items;
  try {
    const options = filtersToApi(TICKER_FILTERS);
    options.page_size = TICKER_SIZE;
    const answers = await Promise.all([getIndex(), getItems(options)]);
    index = answers[0];
    items = answers[1].items;
  } catch (error) {
    return null;
  }

  // One set of entries. The tape shows it twice in a row, so the scroll can loop without a gap.
  const entries = (
    <>
      <span className="ticker-entry ticker-index">
        <b>{index.name}</b> {Number(index.value).toFixed(2)} <ChangeText percent={index.change_1d_pct} />
      </span>
      {items.map((item) => (
        <Link key={item.id} href={inspectHref(item.id, TICKER_FILTERS)} className="ticker-entry">
          <b>{shortLabel(item.market_hash_name)}</b> {money(item.price)} <ChangeText percent={item.change_1d_pct} />
        </Link>
      ))}
    </>
  );

  return (
    <div className="ticker" aria-label="Prices">
      <div className="ticker-track">
        <div className="ticker-group">{entries}</div>
        <div className="ticker-group" aria-hidden="true">{entries}</div>
      </div>
    </div>
  );
}
