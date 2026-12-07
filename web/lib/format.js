// Small helpers that turn numbers and names into text for the page.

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

// The color for a rarity, or gray if we do not know it.
export function rarityColor(rarity) {
  return RARITY_COLORS[rarity] || "#9aa4ad";
}

// A price with a dollar sign and 2 decimals.
export function money(value) {
  return "$" + Number(value).toFixed(2);
}

// A date and time in the visitor's time zone, for example "Dec 7, 4:26 AM".
export function dateAndTime(value) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// A number with a plus or minus sign and 2 decimals, for example "+0.44".
export function signed(value) {
  const number = Number(value);
  if (number > 0) {
    return "+" + number.toFixed(2);
  }
  return number.toFixed(2);
}

// A share as a whole percent, for example 0.365 becomes "37%".
export function percent(value) {
  return Math.round(Number(value) * 100) + "%";
}

// A small money amount with a sign and 2 decimals, for example "-$0.04".
export function smallMoney(value) {
  const number = Number(value);
  const sign = number < 0 ? "-" : "+";
  return sign + "$" + Math.abs(number).toFixed(2);
}

// Split "AK-47 | Redline (Field-Tested)" into weapon, skin, and wear.
export function splitName(marketHashName) {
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

// Short wear names, like on skin markets: "Field-Tested" becomes "FT".
const SHORT_WEARS = {
  "Factory New": "FN",
  "Minimal Wear": "MW",
  "Field-Tested": "FT",
  "Well-Worn": "WW",
  "Battle-Scarred": "BS",
};

export function shortWear(wear) {
  return SHORT_WEARS[wear] || "";
}

// A short label for small spaces, for example "Crane Flight (FT)" or "ST Asiimov (MW)".
// "ST" marks StatTrak and "SV" marks Souvenir.
export function shortLabel(marketHashName) {
  const name = splitName(marketHashName);

  // A plain knife has no skin name, so use the weapon name.
  let label = name.skin || name.weapon;

  if (marketHashName.includes("StatTrak™")) {
    label = "ST " + label;
  }
  if (marketHashName.startsWith("Souvenir ")) {
    label = "SV " + label;
  }

  const wear = shortWear(name.wear);
  if (wear) {
    label = label + " (" + wear + ")";
  }
  return label;
}

// The change from the day before to the last day, in percent.
export function oneDayChange(points) {
  if (points.length < 2) {
    return null;
  }
  const last = Number(points[points.length - 1].median_price);
  const before = Number(points[points.length - 2].median_price);
  return ((last - before) / before) * 100;
}

// Keep only the last N days of price points.
export function lastDays(points, days) {
  return points.slice(Math.max(0, points.length - days));
}

// The point N days before the last one. If the list is too short, use its first point.
export function pointDaysBefore(points, days) {
  const position = Math.max(0, points.length - 1 - days);
  return points[position];
}

// The index change in percent over N days.
export function percentChange(points, days) {
  const last = points[points.length - 1].value;
  const before = pointDaysBefore(points, days).value;
  return ((last - before) / before) * 100;
}
