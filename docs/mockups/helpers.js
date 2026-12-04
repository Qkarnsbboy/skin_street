// Small helpers that all three mockups share.

// Rarity colors, the same colors that the game uses for each grade.
const RARITY_COLORS = {
  "Consumer Grade": "#b0c3d9",
  "Industrial Grade": "#5e98d9",
  "Mil-Spec Grade": "#4b69ff",
  "Restricted": "#8847ff",
  "Classified": "#d32ce6",
  "Covert": "#eb4b4b",
  "Extraordinary": "#e4ae39",
  "Contraband": "#e4ae39",
};

// Get the color for a rarity, or gray if we do not know it.
function rarityColor(rarity) {
  return RARITY_COLORS[rarity] || "#9aa4ad";
}

// Show a price with a dollar sign. Cheap prices get more decimals.
function money(value) {
  const number = Number(value);
  if (number < 1) {
    return "$" + number.toFixed(3);
  }
  return "$" + number.toFixed(2);
}

// Show a delta with a sign, for example "+0.44" or "-0.56".
function signed(value) {
  const number = Number(value);
  if (number > 0) {
    return "+" + number.toFixed(2);
  }
  return number.toFixed(2);
}

// Split "AK-47 | Redline (Field-Tested)" into its parts.
function splitName(marketHashName) {
  const parts = marketHashName.split(" | ");
  const weapon = parts[0];
  let skin = parts[1] || "";
  let wear = "";
  const wearStart = skin.lastIndexOf(" (");
  if (wearStart !== -1) {
    wear = skin.slice(wearStart + 2, -1);
    skin = skin.slice(0, wearStart);
  }
  return { weapon: weapon, skin: skin, wear: wear };
}

// Short wear names, for example "Field-Tested" becomes "FT".
function shortWear(wear) {
  const SHORT = {
    "Factory New": "FN",
    "Minimal Wear": "MW",
    "Field-Tested": "FT",
    "Well-Worn": "WW",
    "Battle-Scarred": "BS",
  };
  return SHORT[wear] || wear;
}

// Keep only the last N days of the price points.
function lastDays(points, days) {
  return points.slice(Math.max(0, points.length - days));
}

// Build an SVG line chart as a string.
// options: width, height, stroke, fill, grid, step (true = stepped line), padding
function lineChartSvg(points, options) {
  const width = options.width;
  const height = options.height;
  const padding = options.padding || 8;

  // Find the lowest and highest price, so the line fills the chart.
  let low = Infinity;
  let high = -Infinity;
  for (const point of points) {
    const price = Number(point.median_price);
    if (price < low) low = price;
    if (price > high) high = price;
  }
  const range = high - low || 1;

  // Turn each price into an x, y position.
  const positions = [];
  for (let index = 0; index < points.length; index++) {
    const x = padding + (index / (points.length - 1)) * (width - padding * 2);
    const price = Number(points[index].median_price);
    const y = padding + (1 - (price - low) / range) * (height - padding * 2);
    positions.push([x, y]);
  }

  // Build the line path. A stepped line moves flat, then straight up or down.
  let path = "M" + positions[0][0].toFixed(1) + "," + positions[0][1].toFixed(1);
  for (let index = 1; index < positions.length; index++) {
    const [x, y] = positions[index];
    if (options.step) {
      path += " H" + x.toFixed(1) + " V" + y.toFixed(1);
    } else {
      path += " L" + x.toFixed(1) + "," + y.toFixed(1);
    }
  }

  // Grid lines across the chart.
  let grid = "";
  if (options.grid) {
    for (let line = 1; line < 4; line++) {
      const y = (height / 4) * line;
      grid += `<line x1="0" x2="${width}" y1="${y}" y2="${y}" stroke="${options.grid}" stroke-width="1" />`;
    }
  }

  // The shaded area under the line.
  let area = "";
  if (options.fill) {
    const lastX = positions[positions.length - 1][0];
    const areaPath = path + ` L${lastX.toFixed(1)},${height} L${padding},${height} Z`;
    area = `<path d="${areaPath}" fill="${options.fill}" stroke="none" />`;
  }

  return `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" width="100%" height="100%">
      ${grid}
      ${area}
      <path d="${path}" fill="none" stroke="${options.stroke}" stroke-width="${options.strokeWidth || 2}"
            vector-effect="non-scaling-stroke" stroke-linejoin="round" />
    </svg>`;
}

// The lowest and highest price in a list of points.
function priceRange(points) {
  let low = Infinity;
  let high = -Infinity;
  for (const point of points) {
    const price = Number(point.median_price);
    if (price < low) low = price;
    if (price > high) high = price;
  }
  return { low: low, high: high };
}

// The change from the first point to the last point, as a percent.
function percentChange(points) {
  const first = Number(points[0].median_price);
  const last = Number(points[points.length - 1].median_price);
  return ((last - first) / first) * 100;
}
