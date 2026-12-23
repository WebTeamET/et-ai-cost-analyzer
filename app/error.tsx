'use client';

/* If anything on the page breaks, the visitor sees this instead of a technical error */
import { useEffect } from 'react';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="hero">
      <div className="hero-inner">
        <p role="alert">Something went wrong on our side. Please try again in a few minutes.</p>
        <button type="button" className="btn btn-gold" onClick={() => retry()}>Try again</button>
      </div>
    </main>
  );
}
