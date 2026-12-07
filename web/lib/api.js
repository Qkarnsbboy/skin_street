// Functions that get data from the Skin Street API.
// The API address comes from .env.local (NEXT_PUBLIC_API_URL).

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8001";

// Get JSON from one API path. Throw an error if the API answers with an error.
async function getJson(path) {
  const response = await fetch(API_URL + path, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`API error ${response.status} for ${path}`);
  }
  return response.json();
}

// A list of items. options can have: page, page_size, category, sort, search, popular, min_price, min_sales.
export function getItems(options) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(options)) {
    // Leave out empty options, so the API uses its defaults.
    if (value !== undefined && value !== null && value !== "" && value !== false) {
      query.set(name, String(value));
    }
  }
  return getJson("/items?" + query.toString());
}

// One market index: its value, changes, and daily points for one year.
// name: "ss100" (Skin Street 100), "ss30" (Skin Street 30), or "composite" (Skin Composite).
export function getIndex(name = "ss100") {
  return getJson(`/index?name=${name}&range=365D`);
}

// Market breadth (up vs down) and the Skin VIX.
export function getMarketStats() {
  return getJson("/market-stats");
}

// The Skin VIX for each day of the last year.
export function getVix() {
  return getJson("/vix?range=365D");
}

// One index for each category (sector), with changes and a 30-day sparkline.
export function getSectors() {
  return getJson("/sectors");
}

// When the newest prices came in.
export function getLastUpdate() {
  return getJson("/last-update");
}

// One item's details: name, rarity, collection, image, and latest price.
export function getItem(itemId) {
  return getJson(`/items/${itemId}`);
}

// One item's daily prices. range is "7D", "30D", "90D", or "365D".
export function getPrices(itemId, range) {
  return getJson(`/items/${itemId}/prices?range=${range}`);
}

// All of one item's daily prices, from its first day.
export function getAllPrices(itemId) {
  return getJson(`/items/${itemId}/prices/all`);
}

// One item's options chain for one expiry (7, 30, or 90 days).
export function getOptions(itemId, expiry) {
  return getJson(`/items/${itemId}/options?expiry=${expiry}`);
}
