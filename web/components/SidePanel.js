"use client";

import Link from "next/link";
import { money, rarityColor, splitName } from "@/lib/format";
import ChangeBadge from "@/components/ChangeBadge";
import PricePanel from "@/components/PricePanel";
import ChainPanel from "@/components/ChainPanel";

// The detail panel on the right side of the home page.
// item: the selected item from the list. inspectHref: the link to its full inspect page.
export default function SidePanel({ item, inspectHref }) {
  const name = splitName(item.market_hash_name);
  const color = rarityColor(item.rarity);

  return (
    <aside className="side-panel">
      <div className="side-hero">
        <div className="glow-small" style={{ background: color }} />
        <div>
          <div className="grade caps" style={{ color: color }}>{item.rarity}</div>
          <h3>{name.weapon} | {name.skin}</h3>
          <div className="sub">{name.wear}</div>
          <div className="price-line">
            <b>{money(item.price)}</b>
            <ChangeBadge percent={item.change_1d_pct} label="1D" />
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.image_url} alt="" />
        <div className="side-actions">
          <Link href={inspectHref} className="button">⤢ Inspect full screen</Link>
        </div>
      </div>

      {/* key={item.id} starts each panel fresh when another item is picked. */}
      <PricePanel key={"prices-" + item.id} itemId={item.id} color={color} chartHeight={230} />
      <ChainPanel key={"chain-" + item.id} itemId={item.id} detailed={false} />
    </aside>
  );
}
