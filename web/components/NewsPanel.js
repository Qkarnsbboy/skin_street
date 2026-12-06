import PagedRows from "@/components/PagedRows";

// Stories in one page.
const PAGE_SIZE = 5;

// The latest official Counter-Strike news. stories: the list from getNews.
export default function NewsPanel({ stories }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3 className="caps">News</h3>
      </div>
      {stories.length === 0 && <div className="feed-empty">News is not available right now.</div>}
      <PagedRows pageSize={PAGE_SIZE}>
        {stories.map((story) => (
          <a key={story.id} href={story.url} target="_blank" rel="noreferrer" className="feed-row">
            <span className="feed-date">
              {story.date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
            </span>
            <span className="feed-text">
              <b>{story.title}</b>
              <small>{story.preview}</small>
            </span>
          </a>
        ))}
      </PagedRows>
    </section>
  );
}
