"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import LastUpdate from "@/components/LastUpdate";
import Logo from "@/components/Logo";

// The pages in the top bar.
const PAGES = [
  { href: "/", label: "Home" },
  { href: "/skins", label: "Skins" },
  { href: "/watchlist", label: "Watchlist" },
  { href: "/trading", label: "Trading" },
  { href: "/about", label: "About" },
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
        <Logo />
      </Link>
      <nav className="tabs">
        {PAGES.map((page) => (
          <Link key={page.href} href={page.href} className={isActive(page.href) ? "tab caps active" : "tab caps"}>
            {page.label}
          </Link>
        ))}
      </nav>
      <LastUpdate />
      <Link href="/account" className="account-link" aria-label="Account" title="Account">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" />
        </svg>
      </Link>
    </header>
  );
}
