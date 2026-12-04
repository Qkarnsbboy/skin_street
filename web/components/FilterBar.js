"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, PRICE_FLOORS, SORTS, marketHref } from "@/lib/marketQuery";

// The filter bar above the skin grid: category buttons, search, sort, and price.
// Each change goes into the link, so the filters can be shared and the Back button works.
export default function FilterBar({ filters }) {
  const router = useRouter();
  const [searchText, setSearchText] = useState(filters.q);

  // Go to the skin grid with one or more filters changed. Any change starts again at page 1.
  function applyChange(changes) {
    const next = { ...filters, ...changes, page: 1 };
    router.push(marketHref(next));
  }

  // Search when the user presses Enter or clicks the search button.
  function onSearch(event) {
    event.preventDefault();
    applyChange({ q: searchText.trim() });
  }

  // The category buttons, with "All" first.
  const categoryButtons = [{ value: "", label: "All" }];
  for (const category of CATEGORIES) {
    categoryButtons.push({ value: category, label: category });
  }

  return (
    <div className="filter-bar">
      <div className="chips">
        {categoryButtons.map((button) => (
          <button
            key={button.label}
            type="button"
            className={button.value === filters.category ? "chip active" : "chip"}
            onClick={() => applyChange({ category: button.value })}
          >
            {button.label}
          </button>
        ))}
      </div>

      <div className="filter-controls">
        <form className="search" onSubmit={onSearch}>
          <input
            type="search"
            placeholder="Search, for example Redline"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
          <button type="submit" className="chip">Search</button>
        </form>

        <label className="control">
          Sort
          <select value={filters.sort} onChange={(event) => applyChange({ sort: event.target.value })}>
            {SORTS.map((sort) => (
              <option key={sort.value} value={sort.value}>{sort.label}</option>
            ))}
          </select>
        </label>

        <label className="control">
          Price
          <select value={filters.price} onChange={(event) => applyChange({ price: event.target.value })}>
            {PRICE_FLOORS.map((floor) => (
              <option key={floor.value} value={floor.value}>{floor.label}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}
