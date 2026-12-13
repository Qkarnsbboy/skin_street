import { getItems } from "@/lib/api";
import { filtersToApi, filtersToQuery, readFilters } from "@/lib/marketQuery";
import FilterBar from "@/components/FilterBar";
import MarketView from "@/components/MarketView";

export const metadata = { title: "Skins · Skin Street" };

// The Skins page: the filter bar, then the grid of skins.
// The filters come from the link, for example /skins?category=Knives&sort=price_asc.
export default async function SkinsPage({ searchParams }) {
  const filters = readFilters(await searchParams);
  const answer = await getItems(filtersToApi(filters));

  // key makes a fresh view when the filters change. The page number is left out,
  // so a click on a page button keeps the split view open.
  const filtersKey = filtersToQuery({ ...filters, page: 1 });

  return (
    <main className="page">
      <FilterBar key={"filters-" + filtersKey} filters={filters} />
      <MarketView key={"grid-" + filtersKey} filters={filters} answer={answer} />
    </main>
  );
}
