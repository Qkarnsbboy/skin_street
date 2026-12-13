import Link from "next/link";
import { marketHref } from "@/lib/marketQuery";

// With this many pages or fewer, show every page number.
const MAX_SLOTS = 7;

// How many page numbers to show together at the start or the end of the row.
const EDGE_PAGES = 5;

// Stands for the page numbers that are left out.
const GAP = "…";

// All whole numbers from first to last.
function numberRange(first, last) {
  const numbers = [];
  for (let number = first; number <= last; number++) {
    numbers.push(number);
  }
  return numbers;
}

// Choose what to show in the row: page numbers, and "…" for the pages that are left out.
// A long list always has 7 places, so the buttons do not move when the page changes.
function pageSlots(page, totalPages) {
  if (totalPages <= MAX_SLOTS) {
    return numberRange(1, totalPages);
  }

  // Near the start: 1 2 3 4 5 … 24
  if (page < EDGE_PAGES) {
    return [...numberRange(1, EDGE_PAGES), GAP, totalPages];
  }

  // Near the end: 1 … 20 21 22 23 24
  const firstEndPage = totalPages - EDGE_PAGES + 1;
  if (page > firstEndPage) {
    return [1, GAP, ...numberRange(firstEndPage, totalPages)];
  }

  // In the middle: 1 … 11 12 13 … 24
  return [1, GAP, page - 1, page, page + 1, GAP, totalPages];
}

// The "previous" or "next" button. It is gray when there is no such page.
function ArrowLink({ filters, page, totalPages, label, symbol }) {
  if (page < 1 || page > totalPages) {
    return <span className="pager-off" aria-hidden="true">{symbol}</span>;
  }
  return (
    <Link href={marketHref({ ...filters, page: page })} scroll={false} aria-label={label}>
      {symbol}
    </Link>
  );
}

// The small page buttons above the skin grid, for example: ‹ 2 / 13 ›
// With these, nobody has to scroll down to change the page.
export function TopPager({ filters, totalPages }) {
  if (totalPages <= 1) {
    return null;
  }

  const currentPage = filters.page;

  return (
    <nav className="pager top-pager" aria-label="Pages, above the grid">
      <ArrowLink filters={filters} page={currentPage - 1} totalPages={totalPages} label="Previous page" symbol="‹" />
      <b>{currentPage} / {totalPages}</b>
      <ArrowLink filters={filters} page={currentPage + 1} totalPages={totalPages} label="Next page" symbol="›" />
    </nav>
  );
}

// The page buttons under the skin grid, for example: ‹ 1 … 11 12 13 … 24 ›
// scroll={false} keeps the screen in the same place after a click.
export default function Pager({ filters, totalPages }) {
  if (totalPages <= 1) {
    return null;
  }

  const currentPage = filters.page;
  const slots = pageSlots(currentPage, totalPages);

  return (
    <nav className="pager" aria-label="Pages">
      <ArrowLink filters={filters} page={currentPage - 1} totalPages={totalPages} label="Previous page" symbol="‹" />

      {slots.map((slot, index) => {
        if (slot === GAP) {
          return <span key={"gap-" + index} className="pager-gap">{GAP}</span>;
        }
        const isCurrent = slot === currentPage;
        return (
          <Link
            key={slot}
            href={marketHref({ ...filters, page: slot })}
            scroll={false}
            className={isCurrent ? "active" : ""}
            aria-current={isCurrent ? "page" : undefined}
          >
            {slot}
          </Link>
        );
      })}

      <ArrowLink filters={filters} page={currentPage + 1} totalPages={totalPages} label="Next page" symbol="›" />
    </nav>
  );
}
