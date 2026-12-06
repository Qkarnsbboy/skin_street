import { Barlow, Barlow_Condensed, Overpass } from "next/font/google";
import { Suspense } from "react";
import TickerTape from "@/components/TickerTape";
import TopBar from "@/components/TopBar";
import "./globals.css";

// The fonts: Barlow for text, Barlow Condensed for capitals and big numbers,
// and Overpass, a road-sign font, for the logo.
const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-text",
});
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-caps",
});
const overpass = Overpass({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-sign",
});

export const metadata = {
  title: "Skin Street",
  description: "Price charts and model options chains for CS2 skins.",
};

// The frame around every page: the fonts, the top bar, and the ticker tape.
export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable} ${overpass.variable}`}>
      <body>
        {/* The top bar reads the link (for the active tab), so it needs a Suspense wrapper. */}
        <Suspense fallback={<div className="topbar" />}>
          <TopBar />
        </Suspense>
        {/* The tape loads its own data. The page shows while it loads. */}
        <Suspense fallback={<div className="ticker" />}>
          <TickerTape />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
