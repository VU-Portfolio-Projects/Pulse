"use client";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main id="main" className="shell missing">
      <h1>Pulse couldn&apos;t load the dashboard</h1>
      <p>Something went wrong on the server while working out the numbers. Trying again usually fixes it.</p>
      <button className="btn" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
