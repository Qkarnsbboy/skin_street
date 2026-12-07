"use client";

import Link from "next/link";
import { useState } from "react";
import { money, splitName } from "@/lib/format";
import { inspectHref } from "@/lib/marketQuery";
import Chips from "@/components/Chips";

const TAB_OPTIONS = [
  { value: "gainers", label: "Gainers" },
  { value: "losers", label: "Losers" },
  { value: "active", label: "Most active" },
];

// A change in percent, colored green or red, for example "+4.3%".
function changeText(percent) {
  if (percent === null || percent === undefined) {
    return { text: "–", className: "num dim" };
  }
  const number = Number(percent);
  const sign = number > 0 ? "+" : "";
  return { text: sign + number.toFixed(1) + "%", className: number >= 0 ? "num up" : "num down" };
}

// The movers panel: top gainers, top losers, and most active skins, one tab at a time.
// lists: { gainers, losers, active }, each { items, filters }. The filters make the row links.
export default function MoversPanel({ lists }) {
  const [tab, setTab] = useState("gainers");
  const shown = lists[tab];

  return (
    <section className="panel movers-panel">
      <div className="panel-head">
        <h3 className="caps">Movers</h3>
        <Chips options={TAB_OPTIONS} value={tab} onChange={setTab} />
      </div>
      <table className="data-table">
        <thead>
          <tr>
            <th>Skin</th>
            <th className="num">Price</th>
            <th className="num">1D</th>
            <th className="num">Sold 7D</th>
          </tr>
        </thead>
        <tbody>
          {shown.items.map((item) => {
            const name = splitName(item.market_hash_name);
            const change = changeText(item.change_1d_pct);
            return (
              <tr key={item.id}>
                <td className="skin-cell">
                  <Link href={inspectHref(item.id, shown.filters)} className="row-link">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image_url} alt="" />
                    <span>
                      <span className="mover-name">{name.weapon} | {name.skin || "Vanilla"}</span>
                      <small>{name.wear}</small>
                    </span>
                  </Link>
                </td>
                <td className="num">{money(item.price)}</td>
                <td className={change.className}>{change.text}</td>
                <td className="num dim">{item.sales_7d.toLocaleString()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
