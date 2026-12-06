"use client";

// Shown when a page cannot get its data, for example while the free server wakes up.
export default function ErrorPage() {
  return (
    <main className="page">
      <section className="prose">
        <h1 className="caps">Waking up</h1>
        <p>The server was asleep. Wait a minute, then try again.</p>
        <p>
          <button type="button" className="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </p>
      </section>
    </main>
  );
}
