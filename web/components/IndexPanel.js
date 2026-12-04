"use client";

import { useMemo, useState } from "react";
import { lastDays } from "@/lib/format";
import ChangeBadge from "@/components/ChangeBadge";
import Chips from "@/components/Chips";
import PriceChart from "@/components/PriceChart";

const RANGE_OPTIONS = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
  { value: 365, label: "365D" },
];

// The charts this panel can show.
const CHART_OPTIONS = [
  { value: "ss100", label: "Skin Street 100" },
  { value: "ss30", label: "Skin Street 30" },
  { value: "composite", label: "Composite" },
  { value: "vix", label: "Skin VIX" },
];

// The index line is white. The VIX line is gold, so the two are easy to tell apart.
const INDEX_COLOR = "#e8ecef";
const VIX_COLOR = "#e4ae39";

// An index value with 2 decimals and thousands separators, for example "1,032.05".
function formatPoints(value) {
  return Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// A volatility in percent, for example "52.5%".
function formatPercent(value) {
  return Number(value).toFixed(1) + "%";
}

// The VIX change in points over N days, for example "▲ 7.8 pts 30D".
function VixChange({ points, days }) {
  if (points.length <= days) {
    return null;
  }
  const change = points[points.length - 1].value_pct - points[points.length - 1 - days].value_pct;
  const arrow = change >= 0 ? "▲" : "▼";
  // A rising VIX means a more nervous market, so it is red.
  const className = change >= 0 ? "badge down" : "badge up";
  return <span className={className}>{arrow} {Math.abs(change).toFixed(1)} pts {days}D</span>;
}

// The big market chart on the Home page. It shows one of the 3 indexes, or the Skin VIX.
// indexes: { ss100, ss30, composite }, each an API answer from /index. vix: the API answer from /vix.
export default function IndexPanel({ indexes, vix }) {
  const [chart, setChart] = useState("ss100");
  const isVix = chart === "vix";
  const index = indexes[chart];
  const [rangeDays, setRangeDays] = useState(365);

  // The chart needs the same shape as prices: { date, median_price, volume }.
  const chartPoints = useMemo(() => {
    const points = [];
    if (isVix) {
      for (const point of lastDays(vix.points, rangeDays)) {
        points.push({ date: point.date, median_price: point.value_pct, volume: 0 });
      }
    } else {
      for (const point of lastDays(index.points, rangeDays)) {
        points.push({ date: point.date, median_price: point.value, volume: 0 });
      }
    }
    return points;
  }, [isVix, index, vix, rangeDays]);

  // The big number and the changes above the chart.
  let headline;
  if (!isVix) {
    headline = (
      <div className="index-value" title={index.about}>
        <b>{formatPoints(index.value)}</b>
        <ChangeBadge percent={index.change_1d_pct} label="1D" />
        <ChangeBadge percent={index.change_7d_pct} label="7D" />
      </div>
    );
  } else {
    const lastVix = vix.points[vix.points.length - 1];
    headline = (
      <div className="index-value">
        <b>{formatPercent(lastVix.value_pct)}</b>
        <VixChange points={vix.points} days={7} />
        <VixChange points={vix.points} days={30} />
      </div>
    );
  }

  return (
    <section className="panel index-panel">
      <div className="panel-head">
        <div>
          <Chips options={CHART_OPTIONS} value={chart} onChange={setChart} />
          {headline}
        </div>
        <Chips options={RANGE_OPTIONS} value={rangeDays} onChange={setRangeDays} />
      </div>
      <PriceChart
        points={chartPoints}
        color={isVix ? VIX_COLOR : INDEX_COLOR}
        height={300}
        valueLabel={isVix ? "VIX" : "Index"}
        formatValue={isVix ? formatPercent : formatPoints}
        showVolume={false}
      />
    </section>
  );
}
