'use client';

/* For visitors without a usage file: three questions give a rough monthly cost.
   No score and no promised saving, only figures we can show the working for. */
import { useState } from 'react';
import { ANSWER, estimate, ESTIMATE_MODELS, SENT } from '@/lib/estimate';
import { priceById } from '@/lib/prices';
import type { EstimateData } from './EstimateReport';

export default function Estimate({ onShow }: { onShow: (data: EstimateData) => void }) {
  const [model, setModel] = useState('claude-sonnet');
  const [questions, setQuestions] = useState('');
  const [sent, setSent] = useState(SENT[1].tokens);
  const [answer, setAnswer] = useState(ANSWER[1].tokens);
  const n = Math.floor(Number(questions));
  const result = estimate(model, n, sent, answer);

  return (
    <details className="guide">
      <summary><span className="guide-q">No file? Get a rough estimate</span> <span>4 quick questions →</span></summary>
      <div className="guide-body">
        <div className="estimate-fields">
          <label>Which AI do you use?
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {ESTIMATE_MODELS.map((id) => <option key={id} value={id}>{priceById(id)!.label}</option>)}
            </select>
          </label>
          <label>How many questions does it answer in a month?
            <input type="number" min="1" inputMode="numeric" placeholder="For example 5000" value={questions} onChange={(e) => setQuestions(e.target.value)} />
          </label>
          <label>What is sent to the AI each time?
            <select value={sent} onChange={(e) => setSent(Number(e.target.value))}>
              {SENT.map((s) => <option key={s.tokens} value={s.tokens}>{s.label}</option>)}
            </select>
          </label>
          <label>How long are the answers?
            <select value={answer} onChange={(e) => setAnswer(Number(e.target.value))}>
              {ANSWER.map((a) => <option key={a.tokens} value={a.tokens}>{a.label}</option>)}
            </select>
          </label>
        </div>

        {/* The result opens as its own report page */}
        <button type="button" className="btn btn-gold estimate-go" disabled={!result} onClick={() => result && onShow({ ...result, questions: n, sent, answer })}>
          Show my estimate <span aria-hidden="true">→</span>
        </button>
      </div>
    </details>
  );
}
