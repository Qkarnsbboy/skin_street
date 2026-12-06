"use client";

import { useState } from "react";
import Chips from "@/components/Chips";
import PagedRows from "@/components/PagedRows";

// Events in one page.
const PAGE_SIZE = 5;

const TAB_OPTIONS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

// The events box, with an Upcoming tab and a Past tab.
// rows: { upcoming, past }, each a list of finished rows.
export default function EventTabs({ rows }) {
  const [tab, setTab] = useState("upcoming");
  const shownRows = rows[tab];

  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="caps">Events</h3>
        <Chips options={TAB_OPTIONS} value={tab} onChange={setTab} />
      </div>
      {shownRows.length === 0 && <div className="feed-empty">No events.</div>}
      {/* key starts each tab at its first page. */}
      <PagedRows key={tab} pageSize={PAGE_SIZE}>{shownRows}</PagedRows>
    </section>
  );
}
