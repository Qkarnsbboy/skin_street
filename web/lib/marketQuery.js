// The Skins page (the skin grid) keeps its filters in the link, for example:
//   /skins?category=Knives&sort=price_asc&q=fade&price=100&page=2
// These helpers read the filters from the link, and turn them back into a link or an API request.

// There is no "Heavy" here, because we follow no shotguns or machine guns (collector/tracked_skins.txt).
export const CATEGORIES = ["Rifles", "Snipers", "Pistols", "SMGs", "Knives", "Gloves"];

// The choices in the Sort menu. "popular" is not a real sort: it shows only the famous skins, hottest first.
export const SORTS = [
  { value: "hot", label: "Hot (most sales in 7 days)" },
  { value: "popular", label: "Popular skins" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "gainers", label: "1-day change: biggest gain" },
  { value: "losers", label: "1-day change: biggest drop" },
  { value: "move", label: "1-day change: biggest move" },
  { value: "volatility_desc", label: "Volatility: high to low" },
  { value: "volatility_asc", label: "Volatility: low to high" },
];

export const PRICE_FLOORS = [
  { value: "0", label: "Any price" },
  { value: "10", label: "$10+" },
  { value: "100", label: "$100+" },
];

// The filters that a plain /skins link uses.
export const DEFAULT_FILTERS = {
  category: "",
  sort: "hot",
  q: "",
  price: "10",
  sales: 0,
  page: 1,
};

// Items per page on the Skins page. The grid has 6, 4, 3, or 2 columns, and 12 fills the last row of each.
// api/prepare_answers.py uses the same number.
export const MARKET_PAGE_SIZE = 12;

// Read the filters from the link's search params. Unknown values fall back to the defaults.
export function readFilters(searchParams) {
  const filters = { ...DEFAULT_FILTERS };

  if (CATEGORIES.includes(searchParams.category)) {
    filters.category = searchParams.category;
  }

  for (const sort of SORTS) {
    if (sort.value === searchParams.sort) {
      filters.sort = sort.value;
    }
  }

  if (typeof searchParams.q === "string") {
    filters.q = searchParams.q;
  }

  // Old links used ?popular=1. It is a Sort choice now.
  if (searchParams.popular === "1") {
    filters.sort = "popular";
  }

  for (const floor of PRICE_FLOORS) {
    if (floor.value === searchParams.price) {
      filters.price = floor.value;
    }
  }

  // The fewest sales in 7 days. The Home page's movers and volatility rows set it, to skip thin items.
  const sales = Number(searchParams.sales);
  if (sales > 0) {
    filters.sales = sales;
  }

  const page = Number(searchParams.page);
  if (page >= 1) {
    filters.page = page;
  }

  return filters;
}

// Turn filters into the text after "?" in a link. Default values are left out, so links stay short.
export function filtersToQuery(filters) {
  const query = new URLSearchParams();
  if (filters.category) query.set("category", filters.category);
  if (filters.sort !== DEFAULT_FILTERS.sort) query.set("sort", filters.sort);
  if (filters.q) query.set("q", filters.q);
  if (filters.price !== DEFAULT_FILTERS.price) query.set("price", filters.price);
  if (filters.sales > 0) query.set("sales", String(filters.sales));
  if (filters.page !== 1) query.set("page", String(filters.page));
  return query.toString();
}

// The link to the skin grid (the Skins page) with these filters.
export function marketHref(filters) {
  const query = filtersToQuery(filters);
  return query ? "/skins?" + query : "/skins";
}

// The link to one item's inspect page. It keeps the filters, so the arrows and Close work.
export function inspectHref(itemId, filters) {
  const query = filtersToQuery(filters);
  return query ? `/items/${itemId}?${query}` : `/items/${itemId}`;
}

// Turn filters into the options for the API's item list.
// The "popular" sort asks the API for the famous skins only, sorted by 7-day sales.
export function filtersToApi(filters) {
  let sort = filters.sort;
  let popular = false;
  if (filters.sort === "popular") {
    sort = "hot";
    popular = true;
  }

  return {
    page: filters.page,
    page_size: MARKET_PAGE_SIZE,
    category: filters.category,
    sort: sort,
    search: filters.q,
    popular: popular,
    min_price: Number(filters.price),
    min_sales: filters.sales,
  };
}
