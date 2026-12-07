import Link from "next/link";
import { marketHref, DEFAULT_FILTERS } from "@/lib/marketQuery";
import Sparkline from "@/components/Sparkline";

// A change in percent, colored green or red, for example "+4.3%".
function Change({ percent }) {
  if (percent === null || percent === undefined) {
    return <td className="num dim">–</td>;
  }
  const number = Number(percent);
  const className = number >= 0 ? "num up" : "num down";
  const sign = number > 0 ? "+" : "";
  return <td className={className}>{sign}{number.toFixed(1)}%</td>;
}

// The sector table: one index for each category, with its changes and a 30-day sparkline.
// sectors: the "sectors" list from the API's /sectors answer.
export default function SectorTable({ sectors }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="caps">Sectors</h3>
      </div>
      <div className="chain-scroll">
        <table className="data-table sector-table">
          <thead>
            <tr>
              <th>Sector</th>
              <th className="num">Index</th>
              <th className="num">1D</th>
              <th className="num">7D</th>
              <th className="num">30D</th>
              <th className="num">1Y</th>
              <th>30 days</th>
            </tr>
          </thead>
          <tbody>
            {sectors.map((sector) => (
              <tr key={sector.category}>
                <td>
                  <Link href={marketHref({ ...DEFAULT_FILTERS, category: sector.category })} className="row-link">
                    {sector.category}
                  </Link>
                  <span className="members">{sector.members}</span>
                </td>
                <td className="num">{Number(sector.value).toFixed(2)}</td>
                <Change percent={sector.change_1d_pct} />
                <Change percent={sector.change_7d_pct} />
                <Change percent={sector.change_30d_pct} />
                <Change percent={sector.change_1y_pct} />
                <td><Sparkline values={sector.spark} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
