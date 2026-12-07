import { useState } from "react";
import { money, percent, signed, smallMoney } from "@/lib/format";
import Chips from "@/components/Chips";

// How many strikes the short (preview) chain shows.
const PREVIEW_STRIKES = 6;

// The two views of the full chain on a phone.
const PHONE_VIEWS = [
  { value: "simple", label: "Simple" },
  { value: "full", label: "All columns" },
];

// What each column means. The page shows these as tooltips on the column names.
const TIPS = {
  chance: "The model's chance that the option has value at expiry",
  breakeven: "The skin price where the buyer makes back the cost",
  vega: "The change in value when volatility goes up 1 point",
  theta: "The value the option loses each day",
  gamma: "How much delta changes when the skin moves $1",
  delta: "How much the option moves when the skin moves $1",
};

// Keep the rows whose strikes are nearest the spot, still in order from low to high.
function nearestRows(rows, spot, count) {
  const byDistance = rows.slice();
  byDistance.sort((a, b) => Math.abs(a.strike - spot) - Math.abs(b.strike - spot));
  const nearest = byDistance.slice(0, count);
  nearest.sort((a, b) => a.strike - b.strike);
  return nearest;
}

// The column headers: a CALLS band and a PUTS band, then the column names.
function ChainHeader({ detailed }) {
  if (!detailed) {
    return (
      <thead>
        <tr className="group-row">
          <th colSpan={2} className="side-calls">Calls</th>
          <th className="side-mid" />
          <th colSpan={2} className="side-puts">Puts</th>
        </tr>
        <tr>
          <th className="call">Price</th>
          <th className="call" title={TIPS.delta}>Delta</th>
          <th>Strike</th>
          <th className="put" title={TIPS.delta}>Delta</th>
          <th className="put">Price</th>
        </tr>
      </thead>
    );
  }

  // The detailed header is mirrored around the strike.
  return (
    <thead>
      <tr className="group-row">
        <th colSpan={7} className="side-calls">Calls</th>
        <th className="side-mid" />
        <th colSpan={7} className="side-puts">Puts</th>
      </tr>
      <tr>
        <th className="call" title={TIPS.chance}>Chance ITM</th>
        <th className="call" title={TIPS.breakeven}>Breakeven</th>
        <th className="call" title={TIPS.vega}>Vega</th>
        <th className="call" title={TIPS.theta}>Theta</th>
        <th className="call" title={TIPS.gamma}>Gamma</th>
        <th className="call" title={TIPS.delta}>Delta</th>
        <th className="call">Price</th>
        <th>Strike</th>
        <th className="put">Price</th>
        <th className="put" title={TIPS.delta}>Delta</th>
        <th className="put" title={TIPS.gamma}>Gamma</th>
        <th className="put" title={TIPS.theta}>Theta</th>
        <th className="put" title={TIPS.vega}>Vega</th>
        <th className="put" title={TIPS.breakeven}>Breakeven</th>
        <th className="put" title={TIPS.chance}>Chance ITM</th>
      </tr>
    </thead>
  );
}

// One row of the short chain: price and delta on each side of the strike.
function SimpleCells({ row }) {
  return (
    <>
      <td className="call">{money(row.call_price)}</td>
      <td className="call delta">{signed(row.call_delta)}</td>
      <td className="strike">{money(row.strike)}</td>
      <td className="put delta">{signed(row.put_delta)}</td>
      <td className="put">{money(row.put_price)}</td>
    </>
  );
}

// One row of the full chain: each side has its own Greeks, mirrored around the strike.
function DetailedCells({ row }) {
  return (
    <>
      <td className="call dim">{percent(row.call_chance_itm)}</td>
      <td className="call dim">{money(row.call_breakeven)}</td>
      <td className="call greek">{smallMoney(row.vega)}</td>
      <td className="call greek">{smallMoney(row.call_theta)}</td>
      <td className="call greek">{Number(row.gamma).toFixed(3)}</td>
      <td className="call delta">{signed(row.call_delta)}</td>
      <td className="call price">{money(row.call_price)}</td>
      <td className="strike">{money(row.strike)}</td>
      <td className="put price">{money(row.put_price)}</td>
      <td className="put delta">{signed(row.put_delta)}</td>
      <td className="put greek">{Number(row.gamma).toFixed(3)}</td>
      <td className="put greek">{smallMoney(row.put_theta)}</td>
      <td className="put greek">{smallMoney(row.vega)}</td>
      <td className="put dim">{money(row.put_breakeven)}</td>
      <td className="put dim">{percent(row.put_chance_itm)}</td>
    </>
  );
}

// One table of strikes, with a white line where the spot price sits between the strikes.
function ChainTable({ rows, spot, detailed }) {
  const columnCount = detailed ? 15 : 5;

  const tableRows = [];
  let spotLineDone = false;
  for (const row of rows) {
    if (!spotLineDone && row.strike > spot) {
      tableRows.push(
        <tr key="spot" className="spot-line"><td colSpan={columnCount} /></tr>
      );
      spotLineDone = true;
    }
    const rowClass = row.strike < spot ? "itm-call" : "itm-put";
    tableRows.push(
      <tr key={row.strike} className={rowClass}>
        {detailed ? <DetailedCells row={row} /> : <SimpleCells row={row} />}
      </tr>
    );
  }

  return (
    <div className="chain-scroll">
      <table className={detailed ? "chain detailed" : "chain"}>
        <ChainHeader detailed={detailed} />
        <tbody>{tableRows}</tbody>
      </table>
    </div>
  );
}

// The full chain. On a phone, it starts with the short columns, and a button shows the rest.
function FullChain({ rows, spot }) {
  const [phoneView, setPhoneView] = useState("simple");

  let tables;
  if (phoneView === "full") {
    tables = <ChainTable rows={rows} spot={spot} detailed={true} />;
  } else {
    // The stylesheet shows only one of these, depending on the screen width.
    tables = (
      <>
        <div className="hide-on-phone"><ChainTable rows={rows} spot={spot} detailed={true} /></div>
        <div className="only-on-phone"><ChainTable rows={rows} spot={spot} detailed={false} /></div>
      </>
    );
  }

  return (
    <>
      <div className="only-on-phone chain-view">
        <Chips options={PHONE_VIEWS} value={phoneView} onChange={setPhoneView} />
      </div>
      {tables}
    </>
  );
}

// The options chain.
// chain: the API answer for one expiry. detailed: false for the short chain, true for the full one.
export default function OptionsChain({ chain, detailed }) {
  if (!chain.enough_data) {
    return (
      <div className="empty">
        <div>
          <b>Not enough data</b>
          {chain.reason}
        </div>
      </div>
    );
  }

  let table;
  if (detailed) {
    table = <FullChain rows={chain.rows} spot={chain.spot} />;
  } else {
    // The short chain shows only the strikes nearest the spot.
    const rows = nearestRows(chain.rows, chain.spot, PREVIEW_STRIKES);
    table = <ChainTable rows={rows} spot={chain.spot} detailed={false} />;
  }

  return (
    <>
      {table}
      <div className="note">
        Model price · σ {(chain.volatility * 100).toFixed(0)}% · r = 0
      </div>
    </>
  );
}
