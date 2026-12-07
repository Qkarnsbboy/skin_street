"use client";

import { useEffect, useState } from "react";
import { getLastUpdate } from "@/lib/api";
import { dateAndTime } from "@/lib/format";

// The text in the top bar that says when the newest prices came in.
// It loads in the browser, so the time is in the visitor's own time zone.
export default function LastUpdate() {
  const [updatedAt, setUpdatedAt] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const answer = await getLastUpdate();
        setUpdatedAt(answer.updated_at);
      } catch (error) {
        // If the API is down, leave the text out.
      }
    }
    load();
  }, []);

  // The empty box keeps the account button on the right.
  return (
    <span className="last-update">
      {updatedAt && "Prices updated " + dateAndTime(updatedAt)}
    </span>
  );
}
