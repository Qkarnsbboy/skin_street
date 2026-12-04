import Link from "next/link";
import { money, rarityColor, splitName } from "@/lib/format";
import ChangeBadge from "@/components/ChangeBadge";

// What goes inside a tile: rank, 1-day change, image, name, price, sales, volatility, and a rarity stripe.
function TileContent({ item }) {
  const name = splitName(item.market_hash_name);

  let volatilityText = "";
  if (item.volatility) {
    volatilityText = " · σ " + Math.round(item.volatility * 100) + "%";
  }

  return (
    <>
      <div className="tile-top">
        <span className="rank caps">#{item.rank}</span>
        <ChangeBadge percent={item.change_1d_pct} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.image_url} alt="" />
      <div className="weapon">{name.weapon}</div>
      <div className="skin">{name.skin || "Vanilla"}</div>
      <div className="price-row">
        <span className="wear">{name.wear}</span>
        <b>{money(item.price)}</b>
      </div>
      <div className="sold">{item.sales_7d.toLocaleString()} sold in 7 days{volatilityText}</div>
      <span className="stripe" style={{ background: rarityColor(item.rarity) }} />
    </>
  );
}

// One item tile. With href, it is a link. With onClick, it is a button.
// selected: true if the side panel shows this item.
export default function ItemTile({ item, selected, onClick, href }) {
  const className = selected ? "tile selected" : "tile";

  if (href) {
    return (
      <Link href={href} className={className}>
        <TileContent item={item} />
      </Link>
    );
  }

  return (
    <button type="button" className={className} onClick={onClick}>
      <TileContent item={item} />
    </button>
  );
}
