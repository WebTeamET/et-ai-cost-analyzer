/* Only numbers we can explain: parsing, prices and savings */
import { describe, expect, it } from 'vitest';
import { analyse } from '@/lib/analyse';
import { autoMap, cleanRows, parseCSV, whyNoReport, type RawRow } from '@/lib/parse';
import { parsePdfRequest } from '@/lib/pdf/validate';
import { findPrice } from '@/lib/prices';
import { moneySlices } from '@/lib/slices';

const clean = (raw: RawRow[]) => cleanRows(raw, autoMap(Object.keys(raw[0]), raw));
const row = (extra: RawRow = {}): RawRow => ({ model: 'claude-sonnet', input_tokens: 500, output_tokens: 100, ...extra });
const days = (dates: string[]) => {
  const c = clean(dates.map((timestamp) => row({ timestamp })));
  return { c, report: analyse(c.rows, 'general', c.notes, c.warnings) };
};
const two = (n: number) => String(n).padStart(2, '0');

describe('dates', () => {
  it('reads DD/MM/YYYY as 30 days, not 334', () => {
    const { report } = days(Array.from({ length: 30 }, (_, i) => `${two(i + 1)}/11/2026 10:00`));
    expect(report.days).toBe(30);
  });
  it('reads MM/DD/YYYY when the second number is over 12', () => {
    expect(days(Array.from({ length: 30 }, (_, i) => `11/${two(i + 1)}/2026`)).report.days).toBe(30);
  });
  it('does not guess when the order is unclear, and says so', () => {
    const { c, report } = days(Array.from({ length: 12 }, (_, i) => `${two(i + 1)}/11/2026`));
    expect(c.rows.every((r) => r.t === null)).toBe(true);
    expect(report.noDates).toBe(true);
    expect(report.warnings.join(' ')).toMatch(/day\/month or month\/day/);
  });
  it('reads Unix timestamps in seconds and milliseconds', () => {
    const start = Date.UTC(2026, 10, 1) / 1000;
    for (const scale of [1, 1000]) {
      const { c } = days(Array.from({ length: 10 }, (_, i) => String((start + i * 86400) * scale)));
      expect(c.rows[9].t?.toISOString().slice(0, 10)).toBe('2026-11-10');
    }
  });
});

describe('CSV', () => {
  it('keeps ; and tabs inside an unquoted value of a comma file', () => {
    const [r] = parseCSV('model,prompt,input_tokens\ngpt-4o,hi; there\tyou,100\n');
    expect(r).toEqual({ model: 'gpt-4o', prompt: 'hi; there\tyou', input_tokens: '100' });
  });
  it('reads a ; file with decimal commas', () => {
    const raw = parseCSV('model;input_tokens;output_tokens;cost_usd\ngpt-4o;1.234;100;0,0042\n');
    const [r] = clean(raw).rows;
    expect([r.inTok, r.cost]).toEqual([1234, 0.0042]);
  });
  it('does not treat price or amount as the AI cost', () => {
    const map = autoMap(['model', 'input_tokens', 'output_tokens', 'price', 'amount']);
    expect(map.cost).toBeUndefined();
  });
});

describe('model prices', () => {
  it('matches exact ids and date suffixes only', () => {
    expect(findPrice('openai/gpt-4o-2024-08-06')?.id).toBe('gpt-4o');
    expect(findPrice('gpt-4-0613')?.id).toBe('gpt-4');
    expect(findPrice('us.anthropic.claude-sonnet-4-5-20250929-v1:0')?.id).toBe('claude-sonnet-4');
    for (const m of ['gpt-4.1-nano', 'gpt-4-32k', 'gpt-4o-audio-preview', 'gemini-2.5-flash-lite', 'claude-sonnet-9', 'gemini-2.5-pro', 'gemini-2.5-flash', 'claude-3-5-sonnet-20241022', 'claude-3-haiku']) expect(findPrice(m)).toBeNull();
  });
});

describe('nothing to show', () => {
  it('names the unrecognised models instead of showing money', () => {
    const raw = Array.from({ length: 20 }, () => row({ model: 'gpt-4.1-nano' }));
    expect(whyNoReport(clean(raw), autoMap(Object.keys(raw[0])))).toMatch(/"gpt-4\.1-nano"/);
  });
  it('names the unreadable columns', () => {
    const raw = Array.from({ length: 20 }, () => row({ input_tokens: 'n/a' }));
    const map = autoMap(Object.keys(raw[0]));
    expect(whyNoReport(cleanRows(raw, map), map)).toMatch(/"input_tokens"/);
  });
  it('shows nothing when every cost is zero', () => {
    const raw = Array.from({ length: 20 }, () => row({ cost_usd: 0 }));
    expect(whyNoReport(clean(raw), autoMap(Object.keys(raw[0])))).toMatch(/no cost above zero/);
  });
});

describe('savings and totals', () => {
  it('never saves more than was actually paid', () => {
    // Long messages that were billed far below list price (e.g. a discount)
    const raw = Array.from({ length: 100 }, () => row({ model: 'claude-opus', input_tokens: 50_000, output_tokens: 100, cost_usd: 0.0001 }));
    const r = analyse(clean(raw).rows, 'general');
    expect(r.high).toBeGreaterThan(0);
    for (const c of r.cats) expect(c.high).toBeLessThanOrEqual(r.monthly);
  });
  it('handles a very large number of long answers', () => {
    const raw = Array.from({ length: 450_000 }, (_, i) => row({ output_tokens: i % 3 ? 100 : 5000 }));
    expect(() => analyse(clean(raw).rows, 'general')).not.toThrow();
  });
  it('gives the PDF the same total as the screen with many groups', () => {
    const raw = Array.from({ length: 200 }, (_, i) => row({ feature: `part-${i % 20}` }));
    const report = analyse(clean(raw).rows, 'general');
    const pdf = parsePdfRequest({ report, view: { cur: 'USD', per: 'month' } })!;
    expect(moneySlices(pdf.report.byPart).total).toBeCloseTo(moneySlices(report.byPart).total);
  });
});
