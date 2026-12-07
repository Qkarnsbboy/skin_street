import { percentChange } from "@/lib/format";
import Sparkline from "@/components/Sparkline";
import ChangeBadge from "@/components/ChangeBadge";

// The time period of each index box, for both the line and the change.
const SPARK_DAYS = 30;

// The index values for the small chart, as plain numbers.
// 30 days of change needs 31 points: the start, and then 30 more days.
function sparkValues(index) {
  const values = [];
  for (const point of index.points.slice(-(SPARK_DAYS + 1))) {
    values.push(point.value);
  }
  return values;
}

// One small box for an index: its name, value, 30-day change, and a 30-day line.
function IndexCard({ index }) {
  return (
    <section className="panel stat-card">
      <h3 className="caps" title={index.about}>{index.name}</h3>
      <div className="stat-line">
        <b>{Number(index.value).toFixed(2)}</b>
        <ChangeBadge percent={percentChange(index.points, SPARK_DAYS)} label={SPARK_DAYS + "D"} />
      </div>
      <div className="stat-spark">
        <Sparkline values={sparkValues(index)} width={200} height={30} />
      </div>
    </section>
  );
}

// The boxes on the right of the Home page: two more indexes, and market breadth.
// indexes: { ss30, composite }, each an API answer from /index. stats: the API answer from /market-stats.
export default function StatCards({ indexes, stats }) {
  const breadth = stats.breadth;

  // The share of skins that went up, for the bar.
  let upShare = 0;
  if (breadth.total > 0) {
    upShare = (breadth.up / breadth.total) * 100;
  }

  return (
    <div className="stat-cards">
      <IndexCard index={indexes.ss30} />
      <IndexCard index={indexes.composite} />

      <section className="panel stat-card breadth-card">
        <h3 className="caps" title="How many of the Skin Street 100 skins went up or down on the last day">Breadth</h3>
        <div className="breadth-row">
          <span className="up">▲ {breadth.up}</span>
          <div className="breadth-bar">
            <div className="breadth-up" style={{ width: upShare + "%" }} />
          </div>
          <span className="down">▼ {breadth.down}</span>
        </div>
      </section>
    </div>
  );
}
