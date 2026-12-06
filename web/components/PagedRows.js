"use client";

import { Children, useState } from "react";

// Shows a few rows at a time, with buttons to go to the next or previous page.
// children: all the rows. pageSize: how many rows in one page.
export default function PagedRows({ children, pageSize }) {
  const [page, setPage] = useState(1);

  const rows = Children.toArray(children);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const start = (page - 1) * pageSize;
  const shownRows = rows.slice(start, start + pageSize);

  return (
    <>
      {shownRows}
      {pageCount > 1 && (
        <div className="feed-pager">
          <button type="button" className="chip" disabled={page === 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
            ‹
          </button>
          <span>{page} / {pageCount}</span>
          <button type="button" className="chip" disabled={page === pageCount} onClick={() => setPage(page + 1)} aria-label="Next page">
            ›
          </button>
        </div>
      )}
    </>
  );
}
