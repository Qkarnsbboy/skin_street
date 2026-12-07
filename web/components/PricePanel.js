"use client";

import { useEffect, useMemo, useState } from "react";
import { getAllPrices, getPrices } from "@/lib/api";
import { lastDays } from "@/lib/format";
import Chips from "@/components/Chips";
import PriceChart from "@/components/PriceChart";

const RANGE_OPTIONS = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
  { value: 365, label: "1Y" },
  { value: "all", label: "All" },
];

// The price history panel: range buttons and the chart.
// It loads one year of prices once, then shows the last 7, 30, 90, or 365 days.
// The All button loads the full history. Most visitors do not need it, so it loads only then.
export default function PricePanel({ itemId, color, chartHeight }) {
  const [yearOfPrices, setYearOfPrices] = useState(null);
  const [allPrices, setAllPrices] = useState(null);
  const [range, setRange] = useState(90);

  // Load the prices when the item changes.
  useEffect(() => {
    let cancelled = false;
    getPrices(itemId, "365D").then((answer) => {
      if (!cancelled) {
        setYearOfPrices(answer.points);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [itemId]);

  // Load the full history the first time that someone picks All.
  const needsAllPrices = range === "all" && allPrices === null;
  useEffect(() => {
    if (!needsAllPrices) {
      return undefined;
    }
    let cancelled = false;
    getAllPrices(itemId).then((answer) => {
      if (!cancelled) {
        setAllPrices(answer.points);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [itemId, needsAllPrices]);

  // Cut the year down to the chosen range. useMemo keeps the same list between redraws,
  // so the chart is only rebuilt when the prices or the range really change.
  const points = useMemo(() => {
    if (range === "all") {
      return allPrices;
    }
    if (!yearOfPrices) {
      return null;
    }
    return lastDays(yearOfPrices, range);
  }, [yearOfPrices, allPrices, range]);

  let body = <div className="loading" style={{ height: chartHeight }}>Loading prices…</div>;
  if (points) {
    body = <PriceChart points={points} color={color} height={chartHeight} />;
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3 className="caps">Price history</h3>
        <Chips options={RANGE_OPTIONS} value={range} onChange={setRange} />
      </div>
      {body}
    </div>
  );
}
