'use client';

/* Report header: "Your report is ready" + a checklist where the checks tick off one by one.
   With reduced motion turned on, everything shows at once. */
import { useEffect, useState } from 'react';
import type { Report, Status } from '@/lib/analyse';

const STATUS_TEXT: Record<Status, string> = { loss: 'Money to save', warn: 'Needs attention', ok: 'All good', skip: 'Not checked' };

type Props = { report: Report; title: string; subtitle: string; isSample: boolean; bizSelect: React.ReactNode; onBack: () => void };

export default function ReportIntro({ report: r, title, subtitle, isSample, bizSelect, onBack }: Props) {
  const [done, setDone] = useState(0);
  const ran = r.cats.filter((c) => c.status !== 'skip').length;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setDone(r.cats.length);
    setDone(0);
    const id = setInterval(() => setDone((n) => (n >= r.cats.length ? (clearInterval(id), n) : n + 1)), 260);
    return () => clearInterval(id);
  }, [r]);

  return (
    <section className="intro" aria-labelledby="report-title">
      <div className="intro-inner">
        <div className="intro-copy">
          <button type="button" className="back-link" onClick={onBack}>← Back to the checker</button>
          <p className="intro-badge"><i aria-hidden="true" />AI cost report{isSample && <em>Example data</em>}</p>
          <h1 className="intro-title" id="report-title"><span className="mark">{title}</span></h1>
          <p className="intro-sub">{subtitle}</p>
          <ul className="intro-chips">
            <li>{r.requests.toLocaleString('en-US')} requests checked</li>
            <li>{r.noDates ? 'No usable dates' : `${Math.round(r.days)} days of data`}</li>
            <li>{ran} of {r.cats.length} checks run</li>
          </ul>
          <div className="intro-biz">{bizSelect}</div>
        </div>

        <div className="intro-checks" aria-live="polite">
          <p className="intro-checks-title">{done < r.cats.length ? `Running ${r.cats.length} checks…` : 'All checks complete'}</p>
          <ol>
            {r.cats.map((c, i) => {
              const state = i < done ? c.status : i === done ? 'running' : 'waiting';
              return (
                <li key={c.id} className={`check is-${state}`}>
                  <span className="check-dot" aria-hidden="true" />
                  <span className="check-name">{c.title}</span>
                  <span className="check-state">{i < done ? STATUS_TEXT[c.status] : i === done ? 'Checking' : ''}</span>
                </li>
              );
            })}
          </ol>
          <div className="intro-progress" aria-hidden="true"><div style={{ width: `${(done / r.cats.length) * 100}%` }} /></div>
        </div>
      </div>
    </section>
  );
}
