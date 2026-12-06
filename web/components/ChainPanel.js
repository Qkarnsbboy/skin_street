"use client";

import { useEffect, useState } from "react";
import { getOptions } from "@/lib/api";
import Chips from "@/components/Chips";
import OptionsChain from "@/components/OptionsChain";

const EXPIRY_OPTIONS = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

// The options chain panel: expiry buttons and the chain.
// detailed: false for the short chain (home page), true for the full chain (inspect page).
export default function ChainPanel({ itemId, detailed }) {
  const [expiry, setExpiry] = useState(30);
  const [chain, setChain] = useState(null);

  // Load the chain when the item or the expiry changes.
  useEffect(() => {
    let cancelled = false;
    getOptions(itemId, expiry).then((answer) => {
      if (!cancelled) {
        setChain(answer);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [itemId, expiry]);

  let body = <div className="loading">Loading options…</div>;
  // After a click on another expiry, wait until its own chain is here.
  if (chain && chain.expiry_days === expiry) {
    body = <OptionsChain chain={chain} detailed={detailed} />;
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h3 className="caps">Options chain</h3>
        <Chips options={EXPIRY_OPTIONS} value={expiry} onChange={setExpiry} />
      </div>
      {body}
    </div>
  );
}
