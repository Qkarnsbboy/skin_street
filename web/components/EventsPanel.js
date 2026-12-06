import events from "@/data/events.json";
import teams from "@/data/teams.json";
import EventTabs from "@/components/EventTabs";

const DAY_MS = 24 * 60 * 60 * 1000;

// The winner's logo, in white on a clear background. The PNG files are in public/teams, and data/teams.json lists them.
// A team that is not in the list has no logo.
function TeamLogo({ team }) {
  const logo = teams[team];
  if (!logo) {
    return null;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="team-logo" src={logo} alt="" />;
}

// A date such as "Dec 13" or "Dec 13, 2025".
function shortDate(text, showYear) {
  const date = new Date(text + "T00:00:00Z");
  const options = { month: "short", day: "numeric", timeZone: "UTC" };
  if (showYear) {
    options.year = "numeric";
  }
  return date.toLocaleDateString("en-US", options);
}

// The text on the right of a row: the winner, "Live", or for example "in 36 days".
function statusText(event, today) {
  if (event.end < today) {
    return event.winner || "Ended";
  }
  if (event.start <= today) {
    return "Live";
  }
  const days = Math.round((new Date(event.start) - new Date(today)) / DAY_MS);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

// One event. It links to the event's page on Liquipedia.
function EventRow({ event, today, thisYear }) {
  const status = statusText(event, today);
  const isPast = event.end < today;

  // Past events always show the year. Upcoming events show it only when it is not this year.
  const isThisYear = event.start.startsWith(String(thisYear)) && event.end.startsWith(String(thisYear));
  const showYear = isPast || !isThisYear;

  let statusClass = "feed-when";
  if (status === "Live") {
    statusClass = "feed-when live";
  }
  if (isPast && event.winner) {
    statusClass = "feed-when winner";
  }

  return (
    <a href={event.url} target="_blank" rel="noreferrer" className="feed-row">
      <span className="feed-text">
        <b>
          {event.name}
          {event.major && <span className="major-tag caps">Major</span>}
        </b>
        <small>
          {shortDate(event.start, false)} – {shortDate(event.end, showYear)} · {event.place}
          {!event.confirmed && " · tentative"}
        </small>
      </span>
      <span className={statusClass}>
        {isPast && <TeamLogo team={event.winner} />}
        {status}
      </span>
    </a>
  );
}

// Tournaments, split into upcoming and past. The list is in data/events.json, edited by hand.
// An event moves to the Past tab by itself when it ends. Add its "winner" to the file by hand.
export default function EventsPanel() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const thisYear = now.getUTCFullYear();

  // Oldest first.
  const sorted = events.slice();
  sorted.sort((a, b) => a.start.localeCompare(b.start));

  const upcoming = [];
  const past = [];
  for (const event of sorted) {
    const row = <EventRow key={event.url} event={event} today={today} thisYear={thisYear} />;
    if (event.end >= today) {
      upcoming.push(row);
    } else {
      past.push(row);
    }
  }

  // Past events show the newest first.
  past.reverse();

  return <EventTabs rows={{ upcoming: upcoming, past: past }} />;
}
