// A ticker badge, such as "▲ 2.3%" in green or "▼ 1.1%" in red.
// percent: the change in percent. label: optional text after it, for example "1D".
export default function ChangeBadge({ percent, label }) {
  if (percent === null || percent === undefined) {
    return null;
  }

  const number = Number(percent);
  const isUp = number >= 0;
  const arrow = isUp ? "▲" : "▼";
  const className = isUp ? "badge up" : "badge down";

  return (
    <span className={className}>
      {arrow} {Math.abs(number).toFixed(1)}%{label ? " " + label : ""}
    </span>
  );
}
