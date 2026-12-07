"use client";

import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";

// The width of the value axis on the right. It is fixed, so the chart does not move when the numbers change.
const VALUE_AXIS_WIDTH = 72;

// The date axis: its height, and the most dates to show on it.
const DATE_AXIS_HEIGHT = 26;
const MAX_DATES = 6;

// A chart with more points than this shows months instead of days, or years instead of months.
const MONTHS_AFTER_POINTS = 180;
const YEARS_AFTER_POINTS = 1100;

// A number on the value axis. The space under 0 is for the volume bars, so it has no numbers.
function axisText(value) {
  if (value < 0) {
    return "";
  }
  return value.toFixed(2);
}

// Write a date such as "2026-12-03" in a short form, for example "Dec 3".
function shortDate(date, options) {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

// Find each point where a new month or a new year starts.
// dateLength: how much of the date to compare. 7 compares "2026-12", and 4 compares "2026".
function findStarts(points, dateLength) {
  const starts = [];
  for (let index = 1; index < points.length; index++) {
    const now = points[index].date.slice(0, dateLength);
    const before = points[index - 1].date.slice(0, dateLength);
    if (now !== before) {
      starts.push(index);
    }
  }
  return starts;
}

// Choose the points that get a label on the date axis, at even steps.
// Returns a list of { index, text }, where index is the point's place in the list.
function chooseDates(points) {
  const labels = [];

  // Long charts: the start of months or years.
  if (points.length > MONTHS_AFTER_POINTS) {
    const showYears = points.length > YEARS_AFTER_POINTS;
    const starts = findStarts(points, showYears ? 4 : 7);

    // More than a year of months needs the year too, for example "Jan 26".
    let options = { month: "short" };
    if (showYears) {
      options = { year: "numeric" };
    } else if (starts.length > 12) {
      options = { month: "short", year: "2-digit" };
    }

    const step = Math.ceil(starts.length / MAX_DATES);
    for (let count = 0; count < starts.length; count += step) {
      const index = starts[count];
      labels.push({ index: index, text: shortDate(points[index].date, options) });
    }
    return labels;
  }

  // Short charts: count back from the last day in equal steps.
  const step = Math.max(1, Math.ceil(points.length / MAX_DATES));
  for (let index = points.length - 1; index >= 0; index -= step) {
    labels.push({ index: index, text: shortDate(points[index].date, { month: "short", day: "numeric" }) });
  }
  return labels;
}

// The dates under the chart. The chart library picks uneven days, so we draw our own.
function DateAxis({ points }) {
  return (
    <div className="chart-dates" style={{ height: DATE_AXIS_HEIGHT, marginRight: VALUE_AXIS_WIDTH }}>
      {chooseDates(points).map((label) => (
        <span key={label.index} style={{ left: ((label.index + 0.5) / points.length) * 100 + "%" }}>
          {label.text}
        </span>
      ))}
    </div>
  );
}

// A trading-style chart: a value area, volume bars, value and date axes, and a crosshair.
// points: a list of { date, median_price, volume }. color: the line color. height: in pixels.
// valueLabel and formatValue: how the legend names and shows the value (a price by default).
// showVolume: false hides the volume bars, for example on the index chart.
export default function PriceChart({
  points,
  color,
  height,
  valueLabel = "Price",
  formatValue = money,
  showVolume = true,
}) {
  const boxRef = useRef(null);

  // The chart and its series, after the chart library loads.
  const [parts, setParts] = useState(null);

  // The day shown in the legend. null means "the last day".
  const [hoverDate, setHoverDate] = useState(null);

  const hasPoints = points.length > 0;

  // Make the chart once. New data goes into the same chart, so it does not flash.
  useEffect(() => {
    if (!boxRef.current || !hasPoints) {
      return undefined;
    }

    let chart = null;
    let cancelled = false;

    // Load the chart library only in the browser.
    import("lightweight-charts").then((library) => {
      if (cancelled) {
        return;
      }

      chart = library.createChart(boxRef.current, {
        autoSize: true,
        layout: {
          background: { type: "solid", color: "transparent" },
          textColor: "#8b959e",
          fontFamily: "Barlow, sans-serif",
          fontSize: 12,
        },
        grid: {
          vertLines: { visible: false },
          horzLines: { color: "rgba(255,255,255,0.05)" },
        },
        rightPriceScale: {
          borderColor: "rgba(255,255,255,0.10)",
          scaleMargins: { top: 0.12, bottom: 0.25 },
          minimumWidth: VALUE_AXIS_WIDTH,
        },
        // A very small minBarSpacing lets many years of days fit in one chart.
        timeScale: { visible: false, fixLeftEdge: true, fixRightEdge: true, minBarSpacing: 0.01 },
        crosshair: { mode: library.CrosshairMode.Normal },
        handleScroll: false,
        handleScale: false,
      });

      // The price line, with a soft fill under it.
      const priceSeries = chart.addAreaSeries({
        lineWidth: 2,
        priceFormat: { type: "custom", minMove: 0.01, formatter: axisText },
      });

      // The volume bars, on their own scale at the bottom.
      let volumeSeries = null;
      if (showVolume) {
        volumeSeries = chart.addHistogramSeries({
          priceScaleId: "volume",
          priceFormat: { type: "volume" },
          color: "rgba(139,149,158,0.35)",
        });
        chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      }

      // Show all days again when the chart's width changes. If not, the newest days can be cut off.
      const timeScale = chart.timeScale();
      timeScale.subscribeSizeChange(() => timeScale.fitContent());

      // When the crosshair moves, show that day in the legend.
      chart.subscribeCrosshairMove((param) => {
        setHoverDate(param.time || null);
      });

      setParts({ chart: chart, priceSeries: priceSeries, volumeSeries: volumeSeries });
    });

    // Remove the chart when it leaves the page.
    return () => {
      cancelled = true;
      if (chart) {
        chart.remove();
        setParts(null);
      }
    };
  }, [hasPoints, showVolume]);

  // Put the data and the color into the chart.
  useEffect(() => {
    if (!parts) {
      return;
    }

    const priceData = [];
    const volumeData = [];
    for (const point of points) {
      priceData.push({ time: point.date, value: Number(point.median_price) });
      volumeData.push({ time: point.date, value: point.volume });
    }

    parts.priceSeries.applyOptions({ lineColor: color, topColor: color + "40", bottomColor: color + "00" });
    parts.priceSeries.setData(priceData);
    if (parts.volumeSeries) {
      parts.volumeSeries.setData(volumeData);
    }
    parts.chart.timeScale().fitContent();
  }, [parts, points, color]);

  if (!hasPoints) {
    return <div className="empty" style={{ height }}>No prices</div>;
  }

  // The legend shows the day under the crosshair, or the last day.
  let shownPoint = points[points.length - 1];
  for (const point of points) {
    if (point.date === hoverDate) {
      shownPoint = point;
    }
  }

  return (
    <div className="chart-box" style={{ height }}>
      <div className="chart-legend">
        <span>{shownPoint.date}</span>
        <span>{valueLabel} <b>{formatValue(shownPoint.median_price)}</b></span>
        {showVolume && <span>Volume <b>{shownPoint.volume.toLocaleString()}</b></span>}
      </div>
      <div ref={boxRef} style={{ height: height - DATE_AXIS_HEIGHT }} />
      <DateAxis points={points} />
    </div>
  );
}
