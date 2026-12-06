import { notFound } from "next/navigation";
import { getItem, getItems } from "@/lib/api";
import { filtersToApi, readFilters } from "@/lib/marketQuery";
import InspectView from "@/components/InspectView";

// The inspect page for one item, for example /items/682?sort=popular.
// The Market filters in the link tell the arrows which items come before and after.
export default async function ItemPage({ params, searchParams }) {
  const filters = readFilters(await searchParams);

  // Get the item. If the API does not know it, show the "not found" page.
  let item;
  try {
    item = await getItem((await params).id);
  } catch (error) {
    notFound();
  }

  const listAnswer = await getItems(filtersToApi(filters));

  return <InspectView item={item} neighbors={listAnswer.items} filters={filters} />;
}
