'use client';

/* The report: answer → where to cut first → 7 categories → where the money goes → limits → CTA */
import { useState } from 'react';
import { BUSINESS, pct, topActions, type BizType, type Report as ReportData, type Status } from '@/lib/analyse';
import { CONTACT_URL, limitNotes, money, moneyRange, reviewOffer, type View } from '@/lib/format';
import MoneyChart from './MoneyChart';
import SpendTrend from './SpendTrend';
import { compactParts } from '@/lib/slices';

export default function Report({ report: r, biz }: { report: ReportData; biz: BizType }) {
  const [view, setView] = useState<View>({ cur: 'USD', per: 'month' });
  const [pdfState, setPdfState] = useState<'idle' | 'busy' | 'error'>('idle');
  const lowShare = r.monthly ? r.low / r.monthly : 0;
  const highShare = r.monthly ? r.high / r.monthly : 0;
  const actions = topActions(r);
  const firstLoss = r.cats.findIndex((c) => c.status === 'loss');
  const problems = r.cats.reduce((n, c) => n + c.findings.length, 0);

  const chip: Record<Status, (low: number, high: number) => React.ReactNode> = {
    loss: (lo, hi) => <span className="chip loss">Possible saving {moneyRange(lo, hi, view, true)}</span>,
    warn: () => <span className="chip warn">Needs attention</span>,
    ok: () => <span className="chip ok">✓ All good</span>,
    skip: () => <span className="chip skip">Not checked</span>,
  };

  // Sends only the calculated report (no raw rows) and downloads the PDF the server makes
  async function downloadPdf() {
    setPdfState('busy');
    try {
      const res = await fetch('/api/report-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Customer text ("example") is dropped before anything leaves the browser
        body: JSON.stringify({ report: { ...r, byPart: compactParts(r.byPart) }, view, bizType: biz }, (key, value) => (key === 'example' ? undefined : value)),
        signal: AbortSignal.timeout(75_000), // the server gives up at 60 seconds; don't leave the button spinning
      });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement('a'), { href: url, download: 'ai-cost-report.pdf' });
      a.click();
      URL.revokeObjectURL(url);
      setPdfState('idle');
    } catch (e) {
      console.error('PDF download failed', e);
      setPdfState('error');
    }
  }

  const toggle = <K extends keyof View>(key: K, value: View[K], text: string) => (
    <button type="button" aria-pressed={view[key] === value} onClick={() => setView({ ...view, [key]: value })}>{text}</button>
  );

  return (
    <>
      {/* 1. The answer */}
      <section className="card answer" aria-labelledby="answer-title">
        <div className="answer-top">
          <p className="eyebrow">Your result</p>
          <div className="toggles">
            <div className="toggle" role="group" aria-label="Currency">{toggle('cur', 'USD', '$ USD')}{toggle('cur', 'INR', '₹ INR')}</div>
            <div className="toggle" role="group" aria-label="Period">{toggle('per', 'month', 'Monthly')}{toggle('per', 'year', 'Yearly')}</div>
          </div>
        </div>
        <h2 id="answer-title" className="answer-text">
          {r.partial ? 'The AI requests we could price cost about' : 'Your AI costs about'} {money(r.monthly, view, true)}.{' '}
          {r.high > 0 ? (
            <>You could possibly save <span className="save">{moneyRange(r.low, r.high, view, true)}</span> ({pct(lowShare)} – {pct(highShare)}).</>
          ) : (
            'We did not find clear money waste.'
          )}
        </h2>
        <div className="split-bar">
          <div className="need" style={{ width: `${(1 - highShare) * 100}%` }} />
          <div className="maybe" style={{ width: `${(highShare - lowShare) * 100}%` }} />
          <div className="waste" style={{ width: `${lowShare * 100}%` }} />
        </div>
        <div className="split-legend">
          <span><i style={{ background: '#141414' }} />Money you need</span>
          <span><i className="maybe-dot" />Possible saving</span>
          <span><i style={{ background: '#eda800' }} />Likely saving: at least {money(r.low, view)}</span>
          <span>{r.noDates ? 'No usable dates: the file is counted as one month' : `Based on ${Math.round(r.days)} days of data`}</span>
        </div>
        {r.warnings.map((w, i) => <p className="warn-box" key={i}>⚠️ {w}</p>)}
        <div className="answer-actions">
          <button type="button" className="btn btn-gold" onClick={downloadPdf} disabled={pdfState === 'busy'}>
            {pdfState === 'busy' ? 'Making your PDF…' : 'Download PDF report'}
          </button>
          <a href={CONTACT_URL} className="btn">Talk to an expert</a>
        </div>
        {pdfState === 'error' && <p className="error-msg" role="alert">We could not make the PDF just now. Your report on this page is complete; only the PDF is missing. Please try again in a few minutes.</p>}
      </section>

      {/* 2. Where to cut first */}
      <section className="card" aria-labelledby="first-title">
        <p className="eyebrow">Action plan</p>
        <h2 className="card-title" id="first-title">Where to cut costs <span className="gold">first</span></h2>
        <p className="card-sub">The biggest savings, in order. Start at the top.</p>
        {actions.length ? (
          <ol className="actions">
            {actions.map((a, i) => (
              <li key={i}>
                <div><b>{a.action}</b><small>{a.catTitle}</small></div>
                <span className="amount">Save {moneyRange(a.low!, a.high!, view, true)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="none-box">✓ No clear money waste found in your data.</p>
        )}
      </section>

      {/* 3. Category report */}
      <section className="card" aria-labelledby="cat-title">
        <p className="eyebrow">Details by category</p>
        <h2 className="card-title" id="cat-title">Your report <span className="gold">by category</span></h2>
        <p className="card-sub">We checked {r.cats.length} areas. Open any one to see what is happening, where, how much it costs you and how to fix it.</p>
        <div className="cats">
          {r.cats.map((c, i) => (
            <details className="cat" key={c.id} open={i === firstLoss}>
              <summary>
                <span className="cat-icon" aria-hidden="true">{c.icon}</span>
                <span className="cat-name"><b>{c.title}</b><small>{c.question}</small></span>
                {chip[c.status](c.low, c.high)}
              </summary>
              <div className="cat-body">
                {c.skipReason && <p className="msg">{c.skipReason}</p>}
                {c.okText && <p className="msg ok">✓ {c.okText}</p>}
                {c.findings.map((f, j) => (
                  <div key={j}>
                    <div className="qa">
                      <div><h3>What is happening</h3><p>{f.what}</p></div>
                      <div><h3>Where we found it</h3><p>{f.where}{f.example && ` Most repeated: "${f.example}"`}</p></div>
                      <div className={f.high ? 'is-money' : ''}>
                        <h3>{f.high ? 'Possible saving' : 'What you gain by fixing it'}</h3>
                        <p>{f.high ? moneyRange(f.low!, f.high, view, true) : f.benefit}</p>
                      </div>
                      <div className="is-fix"><h3>How to reduce it</h3><p>{f.fix}</p></div>
                    </div>
                    <p className="qa-note">Note: {f.note}</p>
                  </div>
                ))}
                {c.id === 'quality' && <ReviewBox source={BUSINESS[biz].quality.source} />}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* 4. Where the money goes */}
      <section className="card warm" aria-labelledby="money-title">
        <p className="eyebrow">Spend breakdown</p>
        <h2 className="card-title" id="money-title">Where your money <span className="gold">goes</span></h2>
        <p className="card-sub">Your spend by {r.byPartLabel}, most expensive first.</p>
        <MoneyChart data={r.byPart} view={view} />
      </section>

      {/* 5. Spend over time */}
      {r.trend && r.byDay.length > 1 && (
        <section className="card" aria-labelledby="trend-title">
          <p className="eyebrow">Daily spend</p>
          <h2 className="card-title" id="trend-title">Spend over <span className="gold">time</span></h2>
          <p className="card-sub">Your AI spend for each day in the file. The orange bar is your busiest day.</p>
          <ul className="trend-facts">
            <li><span>Average per day</span><b>{money(r.trend.perDay, { ...view, per: 'month' })}</b></li>
            <li><span>Busiest day</span><b>{new Date(r.trend.busiestDay + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })} · {money(r.trend.busiestCost, { ...view, per: 'month' })}</b></li>
            {r.trend.change !== null && (
              <li className={r.trend.change > 0.05 ? 'up' : r.trend.change < -0.05 ? 'down' : ''}>
                <span>First week → last week</span>
                <b>{Math.abs(r.trend.change) < 0.05 ? 'About the same' : `${r.trend.change > 0 ? '▲ Up' : '▼ Down'} ${pct(Math.abs(r.trend.change))}`}</b>
              </li>
            )}
          </ul>
          <SpendTrend byDay={r.byDay} busiestDay={r.trend.busiestDay} view={view} />
        </section>
      )}

      {/* 6. Limits */}
      <section className="card soft" aria-labelledby="limits-title">
        <p className="eyebrow">Notes</p>
        <h2 className="card-title small" id="limits-title">Good to know</h2>
        <ul className="limits">
          {limitNotes(r.notes, r.priceListDate, view).map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      </section>

      {/* 7. CTA: dark card, same pattern as the Website Health Checker repair box */}
      <section className="cta" aria-labelledby="cta-title">
        <div className="cta-copy">
          <p className="cta-badge"><i aria-hidden="true" />Encircle Managed AI Operations</p>
          <h2 id="cta-title">Ready to turn this report<br />into lower AI costs?</h2>
          <p>
            {problems ? <>We found <b>{problems} {problems === 1 ? 'way' : 'ways'}</b> to improve your AI app{r.high > 0 && <>, worth up to <b>{moneyRange(r.low, r.high, view, true)}</b></>}. </> : null}
            Tell us about your app and we&apos;ll send a clear fix plan. Our team makes the changes, most valuable first, and keeps your AI costs down every month.
          </p>
        </div>
        <a href={CONTACT_URL} className="btn btn-gold cta-btn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>
          Get a fix plan <span aria-hidden="true">→</span>
        </a>
      </section>
    </>
  );
}

function ReviewBox({ source }: { source: string }) {
  const o = reviewOffer(source);
  return (
    <div className="review-box">
      <span className="review-icon" aria-hidden="true">🔍</span>
      <div><b>{o.title}</b><p>{o.text}</p></div>
      <a href={o.url} className="btn btn-sm">{o.button} <span aria-hidden="true">→</span></a>
    </div>
  );
}
