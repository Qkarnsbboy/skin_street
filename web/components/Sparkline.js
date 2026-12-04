// A small line chart with no axes. values: a list of numbers, oldest first.
// upIsGood: true colors a rise green. false colors a rise red, for example for the Skin VIX.
// width, height: the size in pixels.
export default function Sparkline({ values, upIsGood = true, width = 90, height = 26 }) {

  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  const range = high - low || 1;

  // Turn each value into an x,y point.
  const points = [];
  for (let index = 0; index < values.length; index++) {
    const x = (index / (values.length - 1)) * width;
    const y = height - ((values[index] - low) / range) * height;
    points.push(x.toFixed(1) + "," + y.toFixed(1));
  }

  // Green if the line ends higher than it started, red if lower (or the other way for upIsGood = false).
  const isUp = values[values.length - 1] >= values[0];
  const isGood = isUp === upIsGood;
  const color = isGood ? "var(--up)" : "var(--down)";

  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height}>
      <polyline points={points.join(" ")} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  );
}
