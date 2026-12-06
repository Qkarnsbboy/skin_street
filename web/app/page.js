import { getIndex, getItems, getMarketStats, getSectors, getVix } from "@/lib/api";
import { DEFAULT_FILTERS, filtersToApi } from "@/lib/marketQuery";
import { getNews } from "@/lib/news";
import EventsPanel from "@/components/EventsPanel";
import HeatMap from "@/components/HeatMap";
import IndexPanel from "@/components/IndexPanel";
import MoversPanel from "@/components/MoversPanel";
import NewsPanel from "@/components/NewsPanel";
import SectorTable from "@/components/SectorTable";
import StatCards from "@/components/StatCards";

// Rows in each movers tab.
const MOVERS_ROWS = 10;

// Gainers and losers skip thin skins (under 10 sales a day), because their prices are noisy.
const MIN_SALES_FOR_MOVERS = 70;

// The filters behind each movers tab. The row links keep them, so the inspect arrows follow the same list.
const MOVERS_FILTERS = {
  gainers: { ...DEFAULT_FILTERS, sort: "gainers", sales: MIN_SALES_FOR_MOVERS },
  losers: { ...DEFAULT_FILTERS, sort: "losers", sales: MIN_SALES_FOR_MOVERS },
  active: { ...DEFAULT_FILTERS, sort: "hot" },
};

// The heat map shows the Skin Street 100: the hottest 100 skins at $10 or more.
const HEATMAP_FILTERS = { ...DEFAULT_FILTERS, sort: "hot" };
const HEATMAP_SIZE = 100;

// Stories in the news box, over all its pages.
const NEWS_COUNT = 30;

// Get the first rows of one movers list.
async function getMovers(filters) {
  const options = filtersToApi(filters);
  options.page_size = MOVERS_ROWS;
  const answer = await getItems(options);
  return { items: answer.items, filters: filters };
}

// The Home page: a snapshot of the whole skin market, like the front page of an exchange.
export default async function HomePage() {
  // Get all parts of the page at the same time.
  const heatmapOptions = filtersToApi(HEATMAP_FILTERS);
  heatmapOptions.page_size = HEATMAP_SIZE;

  const [ss100, ss30, composite, vix, stats, sectorAnswer, gainers, losers, active, heatmapAnswer, stories] = await Promise.all([
    getIndex("ss100"),
    getIndex("ss30"),
    getIndex("composite"),
    getVix(),
    getMarketStats(),
    getSectors(),
    getMovers(MOVERS_FILTERS.gainers),
    getMovers(MOVERS_FILTERS.losers),
    getMovers(MOVERS_FILTERS.active),
    getItems(heatmapOptions),
    getNews(NEWS_COUNT),
  ]);

  return (
    <main className="page">
      <div className="overview">
        <div className="overview-main">
          <IndexPanel indexes={{ ss100: ss100, ss30: ss30, composite: composite }} vix={vix} />
          <SectorTable sectors={sectorAnswer.sectors} />
        </div>
        <div className="overview-side">
          <StatCards indexes={{ ss30: ss30, composite: composite }} stats={stats} />
          <MoversPanel lists={{ gainers: gainers, losers: losers, active: active }} />
        </div>
      </div>
      <div className="overview-full">
        <HeatMap items={heatmapAnswer.items} filters={HEATMAP_FILTERS} />
      </div>
      <div className="feeds">
        <NewsPanel stories={stories} />
        <EventsPanel />
      </div>
    </main>
  );
}
