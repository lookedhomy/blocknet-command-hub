"use client";

export default function HubError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="shell">
      <h1>Command hub hit a render error</h1>
      <p>The screen failed before it could show chain data. Retry the view. Upstream numbers are not invented while this is down.</p>
      <button className="refresh" type="button" onClick={reset}>
        Retry
      </button>
    </main>
  );
}
