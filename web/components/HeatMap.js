import Link from "next/link";
import { money, splitName } from "@/lib/format";
import { inspectHref } from "@/lib/marketQuery";
import { squarify } from "@/lib/treemap";

// The layouts are made in these units, then shown in percent, so they fit any screen width.
// Phones get their own tall layout, so the boxes are big enough to read and tap.
const WIDE_MAP = { width: 1000, height: 520 };
const PHONE_MAP = { width: 340, height: 600 };

// Space at the top of each sector box for its name.
const SECTOR_LABEL_HEIGHT = 18;

// Changes of this size or more get the strongest color.
const FULL_COLOR_AT_PCT = 5;

// The color for a 1-day change: green up, red down, dark gray near 0.
function changeColor(percent) {
  if (percent === null || percent === undefined) {
    return "rgb(55, 61, 67)";
  }
  const strength = Math.min(Math.abs(Number(percent)) / FULL_COLOR_AT_PCT, 1);
  const gray = [55, 61, 67];
  const target = Number(percent) >= 0 ? [38, 140, 62] : [175, 48, 44];

  // Mix from gray to the target color.
  const mixed = [];
  for (let index = 0; index < 3; index++) {
    mixed.push(Math.round(gray[index] + (target[index] - gray[index]) * strength));
  }
  return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
}

// A position in layout units, as CSS percent.
function toPercentStyle(box, mapSize) {
  return {
    left: (box.x / mapSize.width) * 100 + "%",
    top: (box.y / mapSize.height) * 100 + "%",
    width: (box.width / mapSize.width) * 100 + "%",
    height: (box.height / mapSize.height) * 100 + "%",
  };
}

// One layout of the heat map.
// sectors: the skins grouped by sector. mapSize: the layout's width and height.
function MapLayout({ sectors, filters, mapSize, className }) {
  // First split the map between the sectors, then split each sector between its skins.
  const sectorBoxes = squarify(sectors, { x: 0, y: 0, width: mapSize.width, height: mapSize.height });

  return (
    <div className={"heatmap " + className}>
      {sectorBoxes.map((sectorBox) => {
        const sector = sectorBox.entry;
        const inner = {
          x: sectorBox.x,
          y: sectorBox.y + SECTOR_LABEL_HEIGHT,
          width: sectorBox.width,
          height: Math.max(sectorBox.height - SECTOR_LABEL_HEIGHT, 1),
        };
        const skinBoxes = squarify(sector.skins, inner);

        return (
          <div key={sector.name}>
            <div className="heat-sector" style={toPercentStyle(sectorBox, mapSize)}>
              <span className="caps">{sector.name}</span>
            </div>
            {skinBoxes.map((skinBox) => {
              const item = skinBox.entry.item;
              // Only the skin name, to keep the map clean. The hover text has the full name with the wear.
              const name = splitName(item.market_hash_name);
              const skinName = name.skin || name.weapon;
              const showLabel = skinBox.width > 55 && skinBox.height > 30;
              // Very small boxes skip the picture, so the map does not look busy.
              const showPicture = skinBox.width > 30 && skinBox.height > 22;
              const sign = Number(item.change_1d_pct) > 0 ? "+" : "";
              const changeLabel = item.change_1d_pct === null ? "–" : sign + Number(item.change_1d_pct).toFixed(1) + "%";

              return (
                <Link
                  key={item.id}
                  href={inspectHref(item.id, filters)}
                  className="heat-box"
                  style={{ ...toPercentStyle(skinBox, mapSize), background: changeColor(item.change_1d_pct) }}
                  title={`${item.market_hash_name}\n${money(item.price)} · ${changeLabel}`}
                >
                  {showPicture && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.image_url} alt="" className="heat-picture" loading="lazy" />
                  )}
                  {showLabel && (
                    <>
                      <b>{skinName}</b>
                      <span>{changeLabel}</span>
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// The heat map: one box per skin, grouped by sector.
// Box size = dollars traded in 7 days (price × sales). Box color = 1-day change.
// items: the skins to show. filters: the list they come from, for the inspect links.
export default function HeatMap({ items, filters }) {
  // Group the skins by sector, and add up each sector's dollars traded.
  const sectors = {};
  for (const item of items) {
    const dollars = Number(item.price) * item.sales_7d;
    if (!sectors[item.category]) {
      sectors[item.category] = { name: item.category, value: 0, skins: [] };
    }
    sectors[item.category].value += dollars;
    sectors[item.category].skins.push({ item: item, value: dollars });
  }

  const sectorList = Object.values(sectors);

  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="caps">Heat map</h3>
        <span className="legend-text">Size: $ traded in 7 days · Color: 1-day change</span>
      </div>
      {/* The stylesheet shows only one of these, depending on the screen width. */}
      <MapLayout sectors={sectorList} filters={filters} mapSize={WIDE_MAP} className="hide-on-phone" />
      <MapLayout sectors={sectorList} filters={filters} mapSize={PHONE_MAP} className="heatmap-tall only-on-phone" />
    </section>
  );
}
