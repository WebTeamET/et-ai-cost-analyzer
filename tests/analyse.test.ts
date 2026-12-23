import { describe, expect, it } from 'vitest';
import { analyse, topActions } from '@/lib/analyse';
import { autoMap, cleanRows, missingFields, parseCSV, parseJSON } from '@/lib/parse';
import { estimate, ESTIMATE_MODELS } from '@/lib/estimate';
import { findPrice, priceById } from '@/lib/prices';
import { makeSampleData } from '@/lib/sample-data';
import { parsePdfRequest } from '@/lib/pdf/validate';

const sampleReport = () => {
  const raw = makeSampleData();
  const map = autoMap(Object.keys(raw[0]));
  return analyse(cleanRows(raw, map).rows, 'hotel');
};

describe('import', () => {
  it('reads CSV with quoted commas', () => {
    const rows = parseCSV('model,input_tokens,output_tokens,prompt\nclaude-sonnet,100,50,"hi, there"\n');
    expect(rows[0].prompt).toBe('hi, there');
  });

  it('reads nested JSON and JSON Lines', () => {
    const nested = parseJSON('{"data":[{"model":"gpt-4o","usage":{"prompt_tokens":10,"completion_tokens":5}}]}');
    expect(autoMap(Object.keys(nested[0]))).toMatchObject({ inTok: 'usage_prompt_tokens', outTok: 'usage_completion_tokens' });
    expect(parseJSON('{"model":"a"}\n{"model":"b"}')).toHaveLength(2);
  });

  it('reports missing required columns instead of guessing', () => {
    expect(missingFields(autoMap(['when', 'model']))).toEqual(['inTok', 'outTok']);
  });

  it('skips bad rows and unknown models with a note', () => {
    const raw = [
      { model: 'claude-sonnet', input_tokens: '100', output_tokens: '10' },
      { model: 'claude-sonnet', input_tokens: 'n/a', output_tokens: '10' },
      { model: 'mystery-model', input_tokens: '100', output_tokens: '10' },
    ];
    const { rows, notes, warnings } = cleanRows(raw, autoMap(Object.keys(raw[0])));
    expect(rows).toHaveLength(1);
    expect(notes).toHaveLength(1); // bad row
    expect(warnings[0]).toMatch(/mystery-model/); // unpriced model, shown at the top
  });
});

describe('cost formulas', () => {
  it('matches the most specific model name', () => {
    expect(findPrice('gpt-4o-mini-2024-07-18')?.id).toBe('gpt-4o-mini');
    expect(findPrice('claude-sonnet-4-5-20250929')?.id).toBe('claude-sonnet-4');
    expect(findPrice('claude-sonnet-4-20250514')?.id).toBe('claude-sonnet-4');
    expect(findPrice('claude-sonnet-5-6')?.id).toBe('claude-sonnet');
    expect(findPrice('claude-opus-4-1-20250805')?.id).toBe('claude-opus-4');
    expect(findPrice('claude-opus-4-8')?.id).toBe('claude-opus-4.5');
    expect(findPrice('claude-haiku-4-5-20251001')?.id).toBe('claude-haiku-4');
  });

  it('prices tokens per million', () => {
    const raw = [{ model: 'claude-sonnet', input_tokens: 1_000_000, output_tokens: 1_000_000 }];
    expect(cleanRows(raw, autoMap(Object.keys(raw[0]))).rows[0].cost).toBe(12);
  });

  it('uses the cost column when the file has one', () => {
    const raw = [{ model: 'claude-sonnet', input_tokens: 1, output_tokens: 1, cost_usd: '2.50' }];
    expect(cleanRows(raw, autoMap(Object.keys(raw[0]))).rows[0].cost).toBe(2.5);
  });
});

describe('report', () => {
  it('is the same every time for the same data', () => {
    expect(JSON.stringify(sampleReport())).toBe(JSON.stringify(sampleReport()));
  });

  it('finds the planted problems in the sample', () => {
    const r = sampleReport();
    const status = Object.fromEntries(r.cats.map((c) => [c.id, c.status]));
    // Sample failures produced no tokens, so they are "needs attention", not money
    expect(status).toEqual({ model: 'loss', repeat: 'loss', size: 'loss', length: 'loss', fail: 'warn', speed: 'warn', biz: 'warn', quality: 'warn' });
    expect(r.low).toBeGreaterThan(0);
    expect(r.low).toBeLessThan(r.high);
    expect(r.high).toBeLessThan(r.monthly);
    expect(r.detail).toBe('request');
    expect(r.warnings).toEqual([]);
    expect(topActions(r)[0].high).toBeGreaterThanOrEqual(topActions(r)[1].high!);
    for (const f of r.cats.flatMap((c) => c.findings)) if (f.high) expect(f.low!).toBeLessThan(f.high);
  });

  it('counts failed requests as money only when tokens were used', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ model: 'claude-sonnet', input_tokens: 500, output_tokens: i < 10 ? 200 : 100, status: i < 10 ? 'error' : 'ok' }));
    const r = analyse(cleanRows(rows, autoMap(Object.keys(rows[0]))).rows, 'general');
    const fail = r.cats.find((c) => c.id === 'fail')!;
    expect(fail.status).toBe('loss');
    expect(fail.high).toBeGreaterThan(fail.low);
  });

  it('detects daily-total exports and only runs the checks that still work', () => {
    const rows = Array.from({ length: 30 }, (_, d) => ({ start_time: `2026-11-${String(d + 1).padStart(2, '0')}`, model: 'gpt-4o', input_tokens: 9_000_000, output_tokens: 400_000, num_model_requests: 3000 }));
    const r = analyse(cleanRows(rows, autoMap(Object.keys(rows[0]))).rows, 'general');
    expect(r.detail).toBe('totals');
    expect(r.requests).toBe(90_000);
    expect(r.warnings[0]).toMatch(/daily or hourly totals/);
    expect(r.cats.find((c) => c.id === 'model')!.status).toBe('warn'); // share of spend on expensive models, no money claimed
    expect(r.cats.find((c) => c.id === 'repeat')!.status).toBe('skip');
    expect(r.cats.find((c) => c.id === 'size')!.status).toBe('loss'); // 3,000 tokens per request on average
  });

  it('flags answer-quality warning signs and compares with the rest of the app', () => {
    const rows = Array.from({ length: 200 }, (_, i) => {
      const booking = i % 2 === 0;
      return { timestamp: `2026-11-0${1 + (i % 5)}T10:${String(i % 60).padStart(2, '0')}:00Z`, model: 'claude-haiku', input_tokens: 300, output_tokens: 80, feature: booking ? 'booking' : 'faq', feedback: booking ? (i % 4 === 0 ? '👎' : '👍') : '👍' };
    });
    const r = analyse(cleanRows(rows, autoMap(Object.keys(rows[0]))).rows, 'hotel');
    const q = r.cats.find((c) => c.id === 'quality')!;
    expect(q.status).toBe('warn');
    expect(q.findings[0].where).toMatch(/50% of rated answers got a thumbs down.*rest of your app: 0\.0%/);
    expect(q.findings[0].high).toBeUndefined(); // warning signs never claim money
  });

  it('reads 1–5 ratings as feedback', () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({ model: 'claude-haiku', input_tokens: 300, output_tokens: 80, rating: i < 20 ? 1 : 5 }));
    const { rows: clean } = cleanRows(rows, autoMap(Object.keys(rows[0])));
    expect(clean.filter((r) => r.feedback === -1)).toHaveLength(20);
    expect(clean.filter((r) => r.feedback === 1)).toHaveLength(20);
  });

  it('warns when the file covers less than 7 days', () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ timestamp: `2026-11-01T${String(8 + (i % 10)).padStart(2, '0')}:00:00Z`, model: 'claude-haiku', input_tokens: 300, output_tokens: 80 }));
    const r = analyse(cleanRows(rows, autoMap(Object.keys(rows[0]))).rows, 'general');
    expect(r.warnings.some((w) => /at least 7 days/.test(w))).toBe(true);
  });

  it('marks checks as not checked when a column is missing', () => {
    const raw = makeSampleData().map(({ model, input_tokens, output_tokens }) => ({ model, input_tokens, output_tokens }));
    const r = analyse(cleanRows(raw, autoMap(Object.keys(raw[0]))).rows, 'general');
    for (const id of ['repeat', 'fail', 'speed', 'biz', 'quality']) expect(r.cats.find((c) => c.id === id)?.status).toBe('skip');
  });
});

describe('PDF request check', () => {
  it('accepts a real report and rejects tampered input', () => {
    const report = sampleReport();
    expect(parsePdfRequest({ report, view: { cur: 'INR', per: 'year' }, bizType: 'hotel' })).not.toBeNull();
    expect(parsePdfRequest({ report, view: { cur: 'EUR', per: 'year' } })).toBeNull();
    expect(parsePdfRequest({ report: { ...report, monthly: -5 }, view: { cur: 'USD', per: 'month' } })).toBeNull();
    expect(parsePdfRequest({ report: { ...report, low: report.high + 1 }, view: { cur: 'USD', per: 'month' } })).toBeNull();
  });
});

describe('estimate without a file', () => {
  it('multiplies questions, tokens and price', () => {
    // 1,000 questions x (1,000 x $2 + 400 x $10) per million = $6
    expect(estimate('claude-sonnet', 1000, 1000, 400)?.monthly).toBeCloseTo(6);
  });

  it('shows nothing until a number is typed', () => {
    expect(estimate('claude-sonnet', 0, 1000, 400)).toBeNull();
  });

  it('only offers models with a price', () => {
    for (const id of ESTIMATE_MODELS) expect(priceById(id)).not.toBeNull();
  });
});
