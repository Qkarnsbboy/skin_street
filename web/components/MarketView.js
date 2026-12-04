"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inspectHref, marketHref } from "@/lib/marketQuery";
import Chips from "@/components/Chips";
import ItemTile from "@/components/ItemTile";
import SidePanel from "@/components/SidePanel";

const VIEW_OPTIONS = [
  { value: "grid", label: "Grid" },
  { value: "split", label: "Split" },
];

// The skin grid, and in split view a detail panel on the right.
// filters: the filters from the link. answer: the API answer for that page.
export default function MarketView({ filters, answer }) {
  const router = useRouter();
  const [view, setView] = useState("grid");
  const [selectedIndex, setSelectedIndex] = useState(0);

  const items = answer.items;
  const selectedItem = items[selectedIndex] || items[0];

  // A click on a tile: in split view, show it in the panel. In grid view, open its inspect page.
  function pickItem(index) {
    if (view === "split") {
      setSelectedIndex(index);
    } else {
      router.push(inspectHref(items[index].id, filters));
    }
  }

  // The page buttons under the grid.
  const pageLinks = [];
  for (let number = 1; number <= answer.total_pages; number++) {
    const href = marketHref({ ...filters, page: number });
    pageLinks.push(
      <Link key={number} href={href} className={number === filters.page ? "active" : ""}>
        {number}
      </Link>
    );
  }

  if (items.length === 0) {
    return <div className="empty">No items match these filters.</div>;
  }

  return (
    <>
      <div className="section-head">
        <span className="count">
          {answer.total_items} items · page {filters.page} of {answer.total_pages}
        </span>
        <Chips options={VIEW_OPTIONS} value={view} onChange={setView} />
      </div>

      <div className={"home view-" + view}>
        <section>
          <div className="grid">
            {items.map((item, index) => (
              <ItemTile
                key={item.id}
                item={item}
                selected={view === "split" && item.id === selectedItem.id}
                onClick={() => pickItem(index)}
              />
            ))}
          </div>
          <div className="pager">{pageLinks}</div>
        </section>

        {view === "split" && (
          <SidePanel item={selectedItem} inspectHref={inspectHref(selectedItem.id, filters)} />
        )}
      </div>
    </>
  );
}
