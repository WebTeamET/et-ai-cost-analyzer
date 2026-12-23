/* Checks the report sent to the PDF route. Anything unexpected is rejected, not guessed.
   Text is length-capped and later escaped, so a tampered request can't inject HTML. */
import type { Report, Category, Finding, Status, BizType } from '../analyse';
import { BUSINESS } from '../analyse';
import type { View } from '../format';
import { compactParts } from '../slices';

const STATUSES: Status[] = ['loss', 'warn', 'ok', 'skip'];
const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const numOk = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e12 ? v : undefined);

function finding(f: unknown): Finding | null {
  if (!f || typeof f !== 'object') return null;
  const o = f as Record<string, unknown>;
  const what = str(o.what), where = str(o.where), fix = str(o.fix), note = str(o.note);
  if (!what || !where || !fix || !note) return null;
  const low = numOk(o.low), high = numOk(o.high);
  if ((low === undefined) !== (high === undefined) || (high !== undefined && low! > high)) return null;
  return { what, where, fix, note, low, high, action: str(o.action, 120), benefit: str(o.benefit) };
}

function category(c: unknown): Category | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  const title = str(o.title, 120), question = str(o.question, 200);
  if (!title || !question || !STATUSES.includes(o.status as Status) || !Array.isArray(o.findings) || o.findings.length > 20) return null;
  const findings = o.findings.map(finding);
  if (findings.some((f) => !f)) return null;
  return {
    id: str(o.id, 20) ?? '', icon: '', title, question,
    status: o.status as Status,
    low: numOk(o.low) ?? 0,
    high: numOk(o.high) ?? 0,
    findings: findings as Finding[],
    skipReason: str(o.skipReason), okText: str(o.okText),
  };
}

function trendOk(t: unknown): Report['trend'] {
  if (!t || typeof t !== 'object') return null;
  const o = t as Record<string, unknown>;
  const perDay = numOk(o.perDay), busiestCost = numOk(o.busiestCost);
  const change = typeof o.change === 'number' && Number.isFinite(o.change) && Math.abs(o.change) < 1000 ? o.change : null;
  return perDay === undefined || busiestCost === undefined ? null : { perDay, busiestDay: str(o.busiestDay, 10) ?? '', busiestCost, change };
}

export function parsePdfRequest(body: unknown): { report: Report; view: View; bizLabel: string; bizType: BizType } | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const r = b.report as Record<string, unknown> | undefined;
  const v = b.view as Record<string, unknown> | undefined;
  if (!r || !v || !Array.isArray(r.cats) || r.cats.length > 10 || !Array.isArray(r.byPart) || !Array.isArray(r.notes) || !Array.isArray(r.warnings)) return null;
  if (!['USD', 'INR'].includes(v.cur as string) || !['month', 'year'].includes(v.per as string)) return null;

  const cats = r.cats.map(category);
  const monthly = numOk(r.monthly), low = numOk(r.low), high = numOk(r.high), days = numOk(r.days);
  if (cats.some((c) => !c) || monthly === undefined || low === undefined || high === undefined || days === undefined || low > high) return null;

  const parts = r.byPart.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>;
    return { name: str(o.name, 60) ?? '', cost: numOk(o.cost) ?? 0 };
  });
  const byPart = compactParts(parts);
  const bizType: BizType = (b.bizType as BizType) in BUSINESS ? (b.bizType as BizType) : 'general';
  const biz = BUSINESS[bizType];

  return {
    report: {
      monthly, low, high, days,
      requests: numOk(r.requests) ?? 0,
      detail: r.detail === 'totals' ? 'totals' : 'request',
      warnings: r.warnings.slice(0, 6).map((w) => str(w, 400) ?? ''),
      byDay: Array.isArray(r.byDay) ? r.byDay.slice(0, 400).map((d) => { const o = (d ?? {}) as Record<string, unknown>; return { day: str(o.day, 10) ?? '', cost: numOk(o.cost) ?? 0 }; }) : [],
      trend: trendOk(r.trend),
      cats: cats as Category[],
      byPartLabel: str(r.byPartLabel, 40) ?? 'part of your app',
      byPart,
      notes: r.notes.slice(0, 6).map((n) => str(n, 300) ?? ''),
      priceListDate: str(r.priceListDate, 40) ?? '',
      noDates: r.noDates === true,
      partial: r.partial === true,
    },
    view: { cur: v.cur as View['cur'], per: v.per as View['per'] },
    bizLabel: biz.label,
    bizType,
  };
}
