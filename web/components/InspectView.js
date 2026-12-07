"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { money, rarityColor, splitName } from "@/lib/format";
import ChangeBadge from "@/components/ChangeBadge";
import PricePanel from "@/components/PricePanel";
import ChainPanel from "@/components/ChainPanel";
import { inspectHref, marketHref } from "@/lib/marketQuery";

// The full inspect page.
// First screen: the skin, large. Scroll down: a big price chart, then the full options chain.
// item: the item's details. neighbors: the skin list it came from, for the ‹ › arrows.
// filters: that list's filters, so Close goes back to the same list.
export default function InspectView({ item, neighbors, filters }) {
  const router = useRouter();
  const name = splitName(item.market_hash_name);
  const color = rarityColor(item.rarity);
  const collection = item.collection ? " · " + item.collection : "";
  const homeHref = marketHref(filters);

  // Find this item in the list, so the arrows can go to the item before and after it.
  let position = -1;
  for (let index = 0; index < neighbors.length; index++) {
    if (neighbors[index].id === item.id) {
      position = index;
    }
  }
  let previousHref = null;
  let nextHref = null;
  let listEntry = null;
  if (position !== -1) {
    const count = neighbors.length;
    const previousItem = neighbors[(position - 1 + count) % count];
    const nextItem = neighbors[(position + 1) % count];
    previousHref = inspectHref(previousItem.id, filters);
    nextHref = inspectHref(nextItem.id, filters);
    listEntry = neighbors[position];
  }

  // Keys: Esc goes back to the skin list. The left and right arrows change the item.
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") {
        router.push(homeHref);
      }
      if (event.key === "ArrowLeft" && previousHref) {
        router.push(previousHref);
      }
      if (event.key === "ArrowRight" && nextHref) {
        router.push(nextHref);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, homeHref, previousHref, nextHref]);

  // Scroll down to the chart and the chain.
  function scrollToPrices() {
    document.getElementById("inspect-sections").scrollIntoView({ behavior: "smooth" });
  }

  let price = null;
  if (item.latest_price) {
    price = item.latest_price.median_price;
  }

  return (
    <main className="inspect">
      <div className="first-screen">
        <div className="glow" style={{ background: color }} />

        <div className="inspect-head">
          <div className="title">
            <div className="grade caps" style={{ color: color }}>{item.rarity}</div>
            <h1>{name.weapon} | {name.skin}</h1>
            <div className="sub">{name.wear}{collection}</div>
          </div>
          <div className="price">
            {price !== null && <b>{money(price)}</b>}
            {listEntry && <ChangeBadge percent={listEntry.change_1d_pct} label="1D" />}
          </div>
          <Link href={homeHref} className="button" aria-label="Close">✕ <span className="hide-on-phone">Close <kbd>Esc</kbd></span></Link>
        </div>

        <div className="stage">
          {previousHref && <Link href={previousHref} className="arrow prev" aria-label="Previous item">‹</Link>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={item.id} src={item.image_url} alt={item.market_hash_name} />
          {nextHref && <Link href={nextHref} className="arrow next" aria-label="Next item">›</Link>}
          {position !== -1 && (
            <span className="counter caps">{position + 1} / {neighbors.length}<span className="hide-on-phone"> · ← → to browse</span></span>
          )}
        </div>

        <button type="button" className="scroll-hint caps" onClick={scrollToPrices}>
          Prices and options<span>↓</span>
        </button>
      </div>

      <div className="inspect-sections" id="inspect-sections">
        <PricePanel key={"prices-" + item.id} itemId={item.id} color={color} chartHeight={460} />
        <ChainPanel key={"chain-" + item.id} itemId={item.id} detailed={true} />
      </div>
    </main>
  );
}
