import Link from "next/link";

export const metadata = { title: "Watchlist · Skin Street" };

// The Watchlist page. Saved skins need user accounts, which come later.
export default function WatchlistPage() {
  return (
    <main className="page">
      <section className="prose">
        <h1 className="caps">Watchlist</h1>
        <p>Coming later. You will be able to save skins and follow their prices and options here.</p>
        <p><Link href="/skins" className="button">Browse skins</Link></p>
      </section>
    </main>
  );
}
