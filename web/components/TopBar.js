"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The pages in the top bar.
const PAGES = [
  { href: "/", label: "Home" },
  { href: "/skins", label: "Skins" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/how-it-works", label: "How it works" },
];

// The bar at the top of every page: the logo and the page tabs.
export default function TopBar() {
  const pathname = usePathname();

  // A tab is active on its own page. The Skins tab is also active on an item's inspect page.
  function isActive(href) {
    if (href === "/") {
      return pathname === "/";
    }
    if (href === "/skins" && pathname.startsWith("/items/")) {
      return true;
    }
    return pathname.startsWith(href);
  }

  return (
    <header className="topbar">
      <Link href="/" className="logo">
        <span className="logo-mark" />
        SKIN STREET
      </Link>
      <nav className="tabs">
        {PAGES.map((page) => (
          <Link key={page.href} href={page.href} className={isActive(page.href) ? "tab caps active" : "tab caps"}>
            {page.label}
          </Link>
        ))}
      </nav>
      <div className="status">
        <span className="dot" />
        Steam prices · updated daily
      </div>
    </header>
  );
}
