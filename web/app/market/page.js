import { redirect } from "next/navigation";

// Old /market links go to the Skins page, with the same filters.
export default async function MarketPage({ searchParams }) {
  const query = new URLSearchParams(await searchParams).toString();
  redirect(query ? "/skins?" + query : "/skins");
}
