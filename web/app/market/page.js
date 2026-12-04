import { redirect } from "next/navigation";

// Old /market links go to the Skins page, with the same filters.
export default function MarketPage({ searchParams }) {
  const query = new URLSearchParams(searchParams).toString();
  redirect(query ? "/skins?" + query : "/skins");
}
