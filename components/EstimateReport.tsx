'use client';

/* The estimate as its own short report page. Everything is worked out in the browser from the visitor's
   answers, so it shows general advice only: never "problems found". */
import { useState } from 'react';
import { PRICES_CHECKED, type estimate } from '@/lib/estimate';
import { CONTACT_URL, money, type View } from '@/lib/format';

export type EstimateData = NonNullable<ReturnType<typeof estimate>> & { questions: number; sent: number; answer: number };

const TIPS = [
  ['Try a cheaper model for simple questions', 'Test it on 50 real questions first and keep it only if the answers are just as good.'],
  ['Save answers to common questions', 'Show the saved answer instead of paying the AI to write it again.'],
  ['Send less text each time', 'Keep instructions short and send only the recent part of a chat.'],
  ['Keep answers short', 'Ask the AI to reply briefly unless the customer needs detail.'],
];

export default function EstimateReport({ data, onBack }: { data: EstimateData; onBack: () => void }) {
  const [view, setView] = useState<View>({ cur: 'USD', per: 'month' });
  const { price, monthly, cheaper, questions, sent, answer } = data;
  const saving = cheaper ? monthly - cheaper.monthly : 0;

  const toggle = <K extends keyof View>(key: K, value: View[K], text: string) => (
    <button type="button" aria-pressed={view[key] === value} onClick={() => setView({ ...view, [key]: value })}>{text}</button>
  );

  return (
    <div className="results estimate">
      <section className="card answer" aria-labelledby="estimate-title">
        <div className="answer-top">
          <p className="eyebrow">Your rough estimate</p>
          <div className="toggles">
            <div className="toggle" role="group" aria-label="Currency">{toggle('cur', 'USD', '$ USD')}{toggle('cur', 'INR', '₹ INR')}</div>
            <div className="toggle" role="group" aria-label="Period">{toggle('per', 'month', 'Monthly')}{toggle('per', 'year', 'Yearly')}</div>
          </div>
        </div>
        <h1 id="estimate-title" className="answer-text">
          Your AI costs about {money(monthly, view, true)}.{' '}
          {cheaper && saving > 0 && <>With {cheaper.label} it could be about <span className="save">{money(cheaper.monthly, view, true)}</span>.</>}
        </h1>
        <p className="card-sub">This is an estimate from your answers, not your bill. Test a cheaper model before you switch.</p>
        <div className="answer-actions">
          <button type="button" className="btn btn-gold" onClick={() => window.print()}>Save as PDF</button>
          <a href={CONTACT_URL} className="btn">Talk to an expert</a>
          <button type="button" className="btn" onClick={onBack}>← Start again</button>
        </div>
      </section>

      <section className="card" aria-labelledby="tips-title">
        <p className="eyebrow">General advice</p>
        <h2 className="card-title" id="tips-title">Ways to <span className="gold">cut the cost</span></h2>
        <p className="card-sub">Common ways to save. We have not checked your app, so these are ideas to test.</p>
        <ol className="actions">
          {TIPS.map(([title, text]) => <li key={title}><div><b>{title}</b><small>{text}</small></div></li>)}
        </ol>
      </section>

      <section className="card soft" aria-labelledby="working-title">
        <h2 className="card-title small" id="working-title">How we worked this out</h2>
        <ul className="limits">
          <li>{questions.toLocaleString('en-US')} questions a month, using {price.label}.</li>
          <li>Each question: {sent.toLocaleString('en-US')} tokens sent at ${price.input} and {answer.toLocaleString('en-US')} tokens answered at ${price.output}, per million tokens. A token is a piece of a word.</li>
          <li>Prices checked on {PRICES_CHECKED}. For your real cost and where money is wasted, upload your usage file.</li>
        </ul>
      </section>
    </div>
  );
}
