"use client";

import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/format";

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

  // The day shown in the legend. null means "the last day".
  const [hoverIndex, setHoverIndex] = useState(null);

  useEffect(() => {
    if (!boxRef.current || points.length === 0) {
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
          vertLines: { color: "rgba(255,255,255,0.04)" },
          horzLines: { color: "rgba(255,255,255,0.05)" },
        },
        rightPriceScale: { borderColor: "rgba(255,255,255,0.10)", scaleMargins: { top: 0.12, bottom: 0.25 } },
        timeScale: { borderColor: "rgba(255,255,255,0.10)", fixLeftEdge: true, fixRightEdge: true },
        crosshair: { mode: library.CrosshairMode.Normal },
        handleScroll: false,
        handleScale: false,
      });

      // The price line, with a soft fill under it.
      const priceSeries = chart.addAreaSeries({
        lineColor: color,
        topColor: color + "40",
        bottomColor: color + "00",
        lineWidth: 2,
        priceFormat: { type: "price", precision: 2, minMove: 0.01 },
      });

      const priceData = [];
      const volumeData = [];
      for (const point of points) {
        priceData.push({ time: point.date, value: Number(point.median_price) });
        volumeData.push({ time: point.date, value: point.volume });
      }
      priceSeries.setData(priceData);

      // The volume bars, on their own scale at the bottom.
      if (showVolume) {
        const volumeSeries = chart.addHistogramSeries({
          priceScaleId: "volume",
          priceFormat: { type: "volume" },
          color: "rgba(139,149,158,0.35)",
        });
        chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
        volumeSeries.setData(volumeData);
      }
      chart.timeScale().fitContent();

      // When the crosshair moves, find that day and show it in the legend.
      chart.subscribeCrosshairMove((param) => {
        if (!param.time) {
          setHoverIndex(null);
          return;
        }
        for (let index = 0; index < points.length; index++) {
          if (points[index].date === param.time) {
            setHoverIndex(index);
            return;
          }
        }
      });
    });

    // Remove the chart when the data changes or the chart leaves the page.
    return () => {
      cancelled = true;
      if (chart) {
        chart.remove();
      }
    };
  }, [points, color, showVolume]);

  if (points.length === 0) {
    return <div className="empty" style={{ height }}>No prices</div>;
  }

  // The legend shows the day under the crosshair, or the last day.
  let shownPoint = points[points.length - 1];
  if (hoverIndex !== null && points[hoverIndex]) {
    shownPoint = points[hoverIndex];
  }

  return (
    <div className="chart-box" style={{ height }} ref={boxRef}>
      <div className="chart-legend">
        <span>{shownPoint.date}</span>
        <span>{valueLabel} <b>{formatValue(shownPoint.median_price)}</b></span>
        {showVolume && <span>Volume <b>{shownPoint.volume.toLocaleString()}</b></span>}
      </div>
    </div>
  );
}
