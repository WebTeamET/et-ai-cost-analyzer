/* The 8 checks. Fixed formulas only: the same file always gives the same report.
   Savings are a range (low–high) because each fix depends on things the data can't show.
   The Report holds no raw rows, so it is safe to send to the PDF route. */
import type { Row } from './parse';
import { priceById, PRICE_LIST_DATE, tokenCost } from './prices';

const SHORT_IN = 1500; // "short question" limits for the model check
const SHORT_OUT = 400;
const BIG_IN = 2000; // "long message" limit
const MIN_DAYS = 7; // less data than this gets a warning
export const SLOW_MS = 8000;

// Share of the problem cost each fix is likely to save: [low, high].
// Shown to the visitor in each finding's note, so the numbers are never hidden.
const RANGE = {
  model: [0.5, 1.0], // half to all short questions can move to the cheaper model
  repeat: [0.5, 0.9], // half to 90% of repeats can use a saved answer
  size: [0.15, 0.4], // trimming and prompt caching cut 15–40% of long-message input cost
  length: [0.25, 0.75], // a length limit removes a quarter to three quarters of the extra
} as const;

export type BizType = 'general' | 'hotel' | 'ecommerce' | 'saas';
export type Status = 'loss' | 'warn' | 'ok' | 'skip';

export type Finding = {
  /** Possible monthly saving in USD, low and high. Absent when the gain is not money */
  low?: number;
  high?: number;
  action?: string;
  what: string;
  where: string;
  /** A customer's own words. Shown on screen only, never sent to the server. */
  example?: string;
  fix: string;
  note: string;
  benefit?: string;
};

export type Category = {
  id: string;
  icon: string;
  title: string;
  question: string;
  status: Status;
  low: number;
  high: number;
  findings: Finding[];
  skipReason?: string;
  okText?: string;
};

export type Report = {
  monthly: number;
  low: number;
  high: number;
  days: number;
  requests: number;
  /** "request": one line per AI request. "totals": daily/hourly totals, so most checks can't run */
  detail: 'request' | 'totals';
  cats: Category[];
  byPartLabel: string;
  byPart: { name: string; cost: number }[];
  /** Spend per calendar day (USD, not scaled to a month) */
  byDay: { day: string; cost: number }[];
  /** Spend over time; null without dates */
  trend: { perDay: number; busiestDay: string; busiestCost: number; change: number | null } | null;
  /** Shown at the top of the report: things that make the result less certain */
  warnings: string[];
  notes: string[];
  priceListDate: string;
  /** No usable dates: the whole file is treated as one month */
  noDates?: boolean;
  /** Some rows could not be priced, so the figures cover only part of the file */
  partial?: boolean;
};

export const BUSINESS: Record<BizType, { label: string; pattern: RegExp; area: string; risk: string; quality: { title: string; answers: string; goal: string; gain: string; source: string; fix: string } }> = {
  hotel: {
    label: 'Hotel or booking', pattern: /book|reserv|avail|room|check.?in|price|quote|rate/i, area: 'booking and room availability', risk: 'failed bookings or wrong room availability',
    quality: { title: 'Signs of wrong booking answers', answers: 'booking and room answers', goal: 'completed a booking', gain: 'more guests complete a booking', source: 'your booking system', fix: 'Check the AI reads live room availability and prices before it answers, and is told never to guess them. Read the chats where guests asked again or gave a thumbs down: they show what went wrong.' },
  },
  ecommerce: {
    label: 'Online shop', pattern: /product|recommend|search|cart|order|catalog/i, area: 'product search and suggestions', risk: 'wrong or missing product suggestions',
    quality: { title: 'Signs of wrong product suggestions', answers: 'product suggestions', goal: 'bought or added to cart', gain: 'more shoppers buy', source: 'your product list', fix: 'Check the AI gets your live product list (price, stock, colour, size) and is told to suggest only from it. Read the chats where shoppers asked again or gave a thumbs down: they show what went wrong.' },
  },
  saas: {
    label: 'Customer support', pattern: /support|ticket|chat|help|faq|reply/i, area: 'support replies', risk: 'customers asking again because the first answer did not help',
    quality: { title: "Signs support answers aren't helping", answers: 'support answers', goal: 'had their issue solved', gain: 'more issues get solved without a person', source: 'your help articles', fix: 'Check the AI uses your latest help articles and passes hard cases to a person. Read the chats where customers asked again or gave a thumbs down: they show what went wrong.' },
  },
  general: {
    label: 'Something else', pattern: /./, area: 'each part of your app', risk: 'a broken or slow feature',
    quality: { title: "Signs answers aren't helping", answers: 'answers', goal: 'reached their goal', gain: 'more customers reach their goal', source: 'your own data', fix: 'Check the AI gets complete, up-to-date information for these questions. Read the chats where customers asked again or gave a thumbs down: they show what went wrong.' },
  },
};

/* ---------- Maths helpers ---------- */

const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
function quantile(a: number[], q: number) {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0;
}
const median = (a: number[]) => quantile(a, 0.5);
function groupBy<T>(a: T[], fn: (x: T) => string) {
  const m: Record<string, T[]> = {};
  for (const x of a) (m[fn(x)] ??= []).push(x);
  return m;
}
export const pct = (x: number) => (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%';
const fmtInt = (n: number) => Math.round(n).toLocaleString('en-US');
export const secs = (ms: number) => (ms / 1000).toFixed(1) + ' seconds';
const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
const share = ([lo, hi]: readonly [number, number]) => `${Math.round(lo * 100)}% – ${Math.round(hi * 100)}%`;

// "Mostly in the faq part of your app (82%)": tells the user WHERE the problem is
function whereIn(list: Row[]) {
  const withF = list.filter((r) => r.feature);
  if (!withF.length) return '';
  const top = Object.entries(groupBy(withF, (r) => r.feature)).sort((a, b) => b[1].length - a[1].length)[0];
  return ` Mostly in the "${top[0]}" part of your app (${pct(top[1].length / withF.length)}).`;
}

/** Daily/hourly totals: rows cover many requests, or token counts are far too big for one request */
function isTotals(rows: Row[]) {
  return median(rows.map((r) => r.count)) > 1 || median(rows.map((r) => r.inTok)) > 100_000;
}

// Savings are worked out at list price. If these rows actually cost less (discounts, caching),
// shrink them in the same proportion, so a saving can never be more than was spent.
function paidShare(rows: Row[]) {
  const list = sum(rows.map((r) => (r.price ? tokenCost(r.price, r.inTok, r.outTok, r.count) : 0)));
  return list > 0 ? Math.min(1, sum(rows.map((r) => r.cost)) / list) : 1;
}

// Savings overlap (a repeated question may also be on the wrong model), so combine instead of adding
const combine = (monthly: number, parts: number[]) =>
  monthly * (1 - parts.reduce((p, s) => p * (1 - Math.min(s / (monthly || 1), 0.95)), 1));

export function analyse(rows: Row[], bizType: BizType, notes: string[] = [], dataWarnings: string[] = [], partial = false): Report {
  const times = rows.map((r) => r.t).filter((t): t is Date => !!t).sort((a, b) => a.getTime() - b.getTime());
  const hasDates = times.length > 1;
  // Days covered: the larger of the time span and the number of calendar days in the file.
  // A daily file from 1 to 28 Nov has a 27-day span but covers 28 days.
  const calendarDays = new Set(times.map((t) => t.toISOString().slice(0, 10))).size;
  const days = hasDates ? Math.max(1, (times[times.length - 1].getTime() - times[0].getTime()) / 864e5, calendarDays) : 30;
  const toMonth = 30 / days;
  const total = sum(rows.map((r) => r.cost));
  const monthly = total * toMonth;
  const requests = sum(rows.map((r) => r.count));
  const detail: Report['detail'] = isTotals(rows) ? 'totals' : 'request';
  const cats: Category[] = [];
  const warnings: string[] = [...dataWarnings];
  const biz = BUSINESS[bizType] ?? BUSINESS.general;
  const hasKey = rows.some((r) => r.key);
  const hasFeature = rows.some((r) => r.feature);
  const hasStatus = rows.some((r) => r.failed !== null);
  const hasLatency = rows.some((r) => r.latency !== null);
  const TOTALS_SKIP = 'Your file has daily totals, not one line per request, so this check can\'t run. Upload a request-level log to unlock it.';

  if (detail === 'totals')
    warnings.push(`Your file has daily or hourly totals, not one line per AI request. We show what you spend, on which models and how it changes over time. Most money-saving checks need a request log, such as an export from Langfuse, LangSmith, Helicone or your own app logs.`);
  if (hasDates && days < MIN_DAYS)
    warnings.push(`Your file covers only ${days < 1.5 ? 'about 1 day' : `${Math.round(days)} days`}. We scaled it up to a month, so a busy or quiet day can make the numbers too high or too low. For a reliable result, upload at least ${MIN_DAYS} days, ideally 30.`);
  // (not repeated when the file had dates we could not use: that warning already explains it)
  if (!hasDates && !dataWarnings.some((w) => w.includes('counted as one month'))) warnings.push('Your file has no dates, so we treated it as one month of usage.');

  const cat = (id: string, icon: string, title: string, question: string): Category => {
    const c: Category = { id, icon, title, question, status: 'ok', low: 0, high: 0, findings: [] };
    cats.push(c);
    return c;
  };
  const skip = (c: Category, why: string) => { c.status = 'skip'; c.skipReason = why; };
  const done = (c: Category, okText?: string) => { if (!c.findings.length && okText) c.okText = okText; };
  const range = (base: number, r: readonly [number, number]) => ({ low: base * r[0] * toMonth, high: base * r[1] * toMonth });

  // 1. Model choice
  {
    const c = cat('model', '🧠', 'Expensive AI for easy questions', 'Are short, simple questions going to your most expensive AI model?');
    if (detail === 'totals') {
      // Daily totals can't show which questions were easy, but they do show how much goes to expensive models
      const pricey = rows.filter((r) => r.price?.cheaper);
      const share = sum(pricey.map((r) => r.cost)) / (total || 1);
      const top = Object.entries(groupBy(pricey, (r) => r.price!.id)).sort((a, b) => sum(b[1].map((r) => r.cost)) - sum(a[1].map((r) => r.cost)))[0];
      if (share < 0.5 || !top) skip(c, TOTALS_SKIP);
      else {
        const from = top[1][0].price!;
        const alt = priceById(from.cheaper!)!;
        c.status = 'warn';
        c.findings.push({
          benefit: `If many of these requests are simple, moving them to ${alt.label} could cut this part of your bill sharply. A request log shows exactly how many.`,
          what: `${pct(share)} of your AI spend goes to expensive models, mostly ${from.label}. Daily totals can't show which questions were easy, so we can't put a number on the saving yet.`,
          where: `${from.label}: ${pct(sum(top[1].map((r) => r.cost)) / (total || 1))} of your spend, ${fmtInt(sum(top[1].map((r) => r.count)))} requests.`,
          fix: `Export a request log (Langfuse, LangSmith, Helicone or your app's logs) and run this check again, or test ${alt.label} on 50 – 100 real questions.`,
          note: 'Based on daily totals only. No money saving is counted until a request log shows which questions are easy.',
        });
      }
    }
    else {
      const byModel = groupBy(rows.filter((r) => r.price?.cheaper), (r) => r.price!.id);
      for (const list of Object.values(byModel)) {
        const short = list.filter((r) => r.inTok <= SHORT_IN && r.outTok <= SHORT_OUT);
        if (short.length < Math.max(20, list.length * 0.05)) continue;
        const from = list[0].price!;
        const alt = priceById(from.cheaper!)!;
        const atList = sum(short.map((r) => tokenCost(from, r.inTok, r.outTok, r.count)));
        const full = (atList - sum(short.map((r) => tokenCost(alt, r.inTok, r.outTok, r.count)))) * paidShare(short);
        if (full <= 0) continue;
        c.findings.push({
          ...range(full, RANGE.model),
          action: `Use ${alt.label} for easy questions`,
          what: `Short questions are answered by ${from.label}, one of the most expensive AI models. Many short questions are easy, like "What time is check-in?", and don't need it.`,
          where: `${fmtInt(short.length)} of ${fmtInt(list.length)} ${from.label} requests (${pct(short.length / list.length)}) were short.${whereIn(short)}`,
          fix: `Test ${alt.label} on these questions. Where the answers are just as good, switch to it and keep ${from.label} for hard tasks.`,
          note: `A short question is not always an easy one. The range assumes ${share(RANGE.model)} of these can move to ${alt.label}. Test on 50 – 100 real questions first.`,
        });
      }
      done(c, 'Your AI models match the type of questions. No cheaper option stood out.');
    }
  }

  // 2. Repeated requests
  {
    const c = cat('repeat', '🔁', 'Paying again for the same question', 'Is your app asking the AI the same thing again and again?');
    if (detail === 'totals') skip(c, TOTALS_SKIP);
    else if (!hasKey) skip(c, 'Your file has no question text or ID column, so we could not check this. Add a "prompt_hash" column to your export to unlock it.');
    else {
      const groups = Object.values(groupBy(rows.filter((r) => r.key), (r) => r.model + '|' + r.key)).filter((g) => g.length > 1);
      const repeats = groups.flatMap((g) => g.slice(1));
      const repeatCost = sum(repeats.map((r) => r.cost));
      if (repeats.length < Math.max(20, rows.length * 0.02) || repeatCost <= 0) done(c, 'Very few questions were repeated.');
      else {
        const top = groups.sort((a, b) => b.length - a.length)[0];
        c.findings.push({
          ...range(repeatCost, RANGE.repeat),
          action: 'Save and reuse answers to common questions',
          what: 'Customers ask the same questions often. Each time, your app pays the AI to write the same answer again.',
          where: `${fmtInt(repeats.length)} requests (${pct(repeats.length / rows.length)}) were exact repeats. The most repeated one was asked ${fmtInt(top.length)} times.${whereIn(repeats)}`,
          example: truncate(top[0].key, 50),
          fix: 'Save the answer the first time and show the saved answer for repeat questions, for example for 24 hours.',
          note: `The range assumes ${share(RANGE.repeat)} of repeats can use a saved answer. Answers that change often, like prices or availability, should not be saved for long.`,
        });
      }
    }
  }

  // 3. Message size (works on daily totals too, using the average per request)
  {
    const c = cat('size', '📄', 'Sending too much text to the AI', 'Does every request send long instructions or chat history?');
    const big = rows.filter((r) => r.inTok / r.count > BIG_IN && r.price);
    const bigReq = sum(big.map((r) => r.count));
    const inputCost = sum(big.map((r) => (r.inTok * r.price!.input) / 1e6)) * paidShare(big);
    if (bigReq < requests * 0.1 || inputCost < total * 0.1) done(c, 'Most messages are a sensible size.');
    else {
      const avgIn = sum(big.map((r) => r.inTok)) / bigReq;
      const avgOut = sum(big.map((r) => r.outTok)) / bigReq;
      c.findings.push({
        ...range(inputCost, RANGE.size),
        action: 'Send shorter messages to the AI',
        what: 'Your app sends a lot of text with each question (instructions, data, chat history) but gets a short answer back. You pay for every word sent.',
        where: `${fmtInt(bigReq)} requests (${pct(bigReq / requests)}) sent long messages, about ${fmtInt(avgIn)} tokens (pieces of words) each on average, for answers of about ${fmtInt(avgOut)} tokens.${whereIn(big)}`,
        fix: 'Ask your developer to turn on "prompt caching" (you pay less for instructions the AI has already seen), send only the recent part of the chat, and remove data the AI does not need.',
        note: `The range assumes these changes cut ${share(RANGE.size)} of what these long messages cost. If you already use prompt caching, expect the lower end.`,
      });
    }
  }

  // 4. Answer length
  {
    const c = cat('length', '📏', 'Answers longer than needed', 'Are some answers much longer than they should be?');
    if (detail === 'totals') skip(c, TOTALS_SKIP);
    else {
      const m = median(rows.map((r) => r.outTok).filter((x) => x > 0));
      const limit = Math.max(3 * m, 800);
      const long = rows.filter((r) => r.outTok > limit && r.price);
      const extra = sum(long.map((r) => ((r.outTok - limit) * r.price!.output) / 1e6)) * paidShare(long);
      if (long.length < 10 || extra * RANGE.length[1] * toMonth < monthly * 0.01) done(c, 'Answer lengths are steady.');
      else
        c.findings.push({
          ...range(extra, RANGE.length),
          action: 'Set a maximum answer length',
          what: 'Some answers are many times longer than normal. Long answers cost more and take longer to appear.',
          where: `A normal answer is about ${fmtInt(m)} tokens, but ${fmtInt(long.length)} answers were over ${fmtInt(limit)} tokens, the longest ${fmtInt(long.reduce((max, r) => Math.max(max, r.outTok), 0))}.${whereIn(long)}`,
          fix: `Set a maximum answer length of about ${fmtInt(limit)} tokens and ask the AI for short, clear answers.`,
          note: `The range assumes ${share(RANGE.length)} of the extra length can be cut. Check that long answers are not needed, for example full itineraries.`,
        });
    }
  }

  // 5. Failed requests. Providers usually don't charge for requests that fail before answering,
  // so only failures that still produced tokens count as money lost.
  {
    const c = cat('fail', '⚠️', 'Requests that failed', 'Are requests failing, so customers get no answer?');
    if (detail === 'totals') skip(c, TOTALS_SKIP);
    else if (!hasStatus) skip(c, 'Your file has no status column, so we could not check for failures.');
    else {
      const known = rows.filter((r) => r.failed !== null);
      const failed = known.filter((r) => r.failed);
      const rate = failed.length / known.length;
      if (rate < 0.02) done(c, `Only ${pct(rate)} of requests failed. That is healthy.`);
      else {
        const paid = failed.filter((r) => r.outTok > 0);
        const paidCost = sum(paid.map((r) => r.cost)) * toMonth;
        c.findings.push({
          ...(paidCost > 0 ? { low: paidCost * 0.5, high: paidCost } : { benefit: 'More customers get an answer. Failed requests are usually not charged, so this is about lost customers, not your AI bill.' }),
          action: paidCost > 0 ? 'Fix the cause of failed requests' : undefined,
          what: `${pct(rate)} of requests failed, so those customers got no answer.`,
          where: `${fmtInt(failed.length)} of ${fmtInt(known.length)} requests failed.${whereIn(failed)}${paidCost > 0 ? ` ${fmtInt(paid.length)} of them failed after the AI had already written part of an answer, so they were charged.` : ''}`,
          fix: 'Check the error messages (timeouts, limits, bad input), retry once after a short wait, and show a friendly message if the AI is busy.',
          note: paidCost > 0
            ? 'Only failures that used tokens are counted as money. Check your provider bill to confirm they were charged.'
            : 'Most providers do not charge for requests that fail before answering, so no money saving is counted here.',
        });
        if (paidCost <= 0) c.status = 'warn';
      }
    }
  }

  // 6. Speed
  {
    const c = cat('speed', '⏱️', 'Slow answers', 'How long do customers wait for an answer?');
    if (detail === 'totals') skip(c, TOTALS_SKIP);
    else if (!hasLatency) skip(c, 'Your file has no response time column, so we could not check speed.');
    else {
      const lat = rows.filter((r) => r.latency !== null);
      const p50 = median(lat.map((r) => r.latency!));
      const slow = lat.filter((r) => r.latency! > SLOW_MS);
      if (slow.length / lat.length < 0.05) done(c, `A typical answer takes ${secs(p50)}. Almost all arrive within ${secs(SLOW_MS)}.`);
      else {
        const slowModel = Object.entries(groupBy(slow, (r) => r.name)).sort((a, b) => b[1].length - a[1].length)[0];
        c.status = 'warn';
        c.findings.push({
          benefit: 'Answers that feel faster, so fewer customers give up.',
          what: `${pct(slow.length / lat.length)} of answers take more than ${secs(SLOW_MS)}. Many people leave before that.`,
          where: `A typical answer takes ${secs(p50)}. Most slow answers came from ${slowModel[0]}.${whereIn(slow)}`,
          fix: 'Show the answer word by word as it is written ("streaming"), and use a faster model for easy questions.',
          note: 'Response time in usage logs is usually the time for the full answer. With streaming, customers see the first words much sooner.',
        });
      }
    }
  }

  // 7. Business checks
  {
    const c = cat('biz', '🏷️', `Problems in ${biz.area}`, 'Checks for problems typical of your kind of AI assistant.');
    if (detail === 'totals') skip(c, TOTALS_SKIP);
    else if (!hasFeature) skip(c, 'Your file has no feature or page column, so we could not check each part of your app separately.');
    else {
      const known = rows.filter((r) => r.failed !== null);
      const overallFail = hasStatus ? known.filter((r) => r.failed).length / known.length : null;
      const overallLat = hasLatency ? median(rows.filter((r) => r.latency !== null).map((r) => r.latency!)) : null;
      for (const [name, list] of Object.entries(groupBy(rows, (r) => r.feature || 'unknown'))) {
        if (!biz.pattern.test(name)) continue;
        const k = list.filter((r) => r.failed !== null);
        const lat = list.filter((r) => r.latency !== null).map((r) => r.latency!);
        const fail = k.length ? k.filter((r) => r.failed).length / k.length : null;
        const fLat = lat.length ? median(lat) : null;
        const highFail = overallFail !== null && fail !== null && fail >= 0.03 && fail > overallFail * 1.3;
        const slowFeat = overallLat !== null && fLat !== null && fLat > overallLat * 1.5;
        if (!highFail && !slowFeat) continue;
        const issue = [highFail && 'fails more often', slowFeat && 'is slower'].filter(Boolean).join(' and ');
        c.findings.push({
          benefit: 'Fewer lost customers in an important part of your app.',
          what: `The "${name}" part of your app ${issue} than the rest. This may mean ${biz.risk}.`,
          where: `"${name}": ${fmtInt(list.length)} requests.${fail !== null && overallFail !== null ? ` ${pct(fail)} failed (whole app: ${pct(overallFail)}).` : ''}${slowFeat ? ` Typical answer ${secs(fLat!)} (whole app: ${secs(overallLat!)}).` : ''}`,
          fix: 'Look at the failed requests here first. Check the AI gets complete and up-to-date data, for example live availability.',
          note: 'Usage data shows patterns, not whether answers were right. A short review of real chats confirms the cause.',
        });
      }
      if (c.findings.length) c.status = 'warn';
      else done(c, `No problems stood out in ${biz.area}.`);
    }
  }

  // 8. Answer quality: warning signs that customers weren't helped (asked again, 👎, didn't click or convert).
  // Signs only, never proof: usage data has no answers to judge.
  {
    const q = biz.quality;
    const c = cat('quality', '💬', q.title, `Are customers getting the right ${q.answers}?`);
    const hasSignals = rows.some((r) => r.session || r.feedback !== null || r.clicked !== null || r.converted !== null);
    if (!hasSignals)
      skip(c, 'Your file has no customer signals, so we could not check this. Add any of these columns to unlock it: session_id (to spot customers asking again), feedback (👍/👎), clicked, or booked / purchased.');
    else {
      // Compare the business area (e.g. booking) with the rest of the app when the file says which part made each request
      const inArea = (r: Row) => bizType !== 'general' && hasFeature && biz.pattern.test(r.feature);
      const area = bizType !== 'general' && hasFeature ? rows.filter(inArea) : rows;
      const rest = bizType !== 'general' && hasFeature ? rows.filter((r) => !inArea(r)) : [];
      const where = area === rows ? 'across your app' : `in ${q.answers}`;

      // "Asked again": the next request in the same chat and same part of the app comes within 90 seconds
      const reasked = new Set<Row>();
      const bySession = groupBy(rows.filter((r) => r.session && r.t), (r) => r.session);
      for (const list of Object.values(bySession)) {
        list.sort((a, b) => a.t!.getTime() - b.t!.getTime());
        for (let i = 0; i < list.length - 1; i++)
          if (list[i + 1].feature === list[i].feature && list[i + 1].t!.getTime() - list[i].t!.getTime() <= 90_000) reasked.add(list[i]);
      }
      const rate = (list: Row[], pick: (r: Row) => boolean | null, min = 20) => {
        const known = list.filter((r) => pick(r) !== null);
        return known.length >= min ? known.filter((r) => pick(r)).length / known.length : null;
      };
      const reask = (list: Row[]) => rate(list, (r) => (r.session && r.t ? reasked.has(r) : null));
      const bad = (list: Row[]) => rate(list, (r) => (r.feedback === null ? null : r.feedback < 0));
      const click = (list: Row[]) => rate(list, (r) => r.clicked);
      const conv = (list: Row[]) => rate(list, (r) => r.converted);
      const vs = (x: number | null) => (x !== null ? ` (rest of your app: ${pct(x)})` : '');

      const signs: string[] = [];
      const [aR, rR] = [reask(area), rest.length ? reask(rest) : null];
      if (aR !== null && (aR >= 0.2 || (rR !== null && aR >= 0.1 && aR >= rR * 1.5))) signs.push(`${pct(aR)} of customers asked again within 90 seconds${vs(rR)}.`);
      const [aB, rB] = [bad(area), rest.length ? bad(rest) : null];
      if (aB !== null && (aB >= 0.15 || (rB !== null && aB >= 0.08 && aB >= rB * 1.5))) signs.push(`${pct(aB)} of rated answers got a thumbs down or a low rating${vs(rB)}.`);
      const [aC, rC] = [click(area), rest.length ? click(rest) : null];
      if (aC !== null && (rC !== null ? aC <= rC * 0.6 : aC < 0.1)) signs.push(`Only ${pct(aC)} of customers clicked what the AI suggested${vs(rC)}.`);
      const [aV, rV] = [conv(area), rest.length ? conv(rest) : null];
      if (aV !== null && (rV !== null ? aV <= rV * 0.6 : aV < 0.05)) signs.push(`Only ${pct(aV)} of customers ${q.goal} after the AI's answer${vs(rV)}.`);

      if (!signs.length) done(c, `No warning signs ${where}: customers seem to get helpful ${q.answers}.`);
      else {
        c.status = 'warn';
        c.findings.push({
          benefit: `Customers get the right answer the first time, and ${q.gain}.`,
          what: `Customers may not be getting the right ${q.answers}. We found ${signs.length === 1 ? 'one warning sign' : `${signs.length} warning signs`} ${where}.`,
          where: signs.join(' '),
          fix: q.fix,
          note: 'These are warning signs, not proof. They show customers were not helped, not exactly what went wrong. A review of real chats confirms the cause.',
        });
      }
    }
  }

  for (const c of cats) {
    c.low = sum(c.findings.map((f) => f.low ?? 0));
    c.high = sum(c.findings.map((f) => f.high ?? 0));
    if (c.high > 0) c.status = 'loss';
  }
  const findings = cats.flatMap((c) => c.findings);

  // Spend split: by part of the app, else by project / API key (dashboard exports), else by model
  const projects = new Set(rows.map((r) => r.project).filter(Boolean));
  const splitBy: 'feature' | 'project' | 'model' = hasFeature ? 'feature' : projects.size > 1 ? 'project' : 'model';
  const partOf = (r: Row) => (splitBy === 'feature' ? r.feature || 'unknown' : splitBy === 'project' ? r.project || 'No project' : r.name);

  // Spend over time
  const byDay = Object.entries(groupBy(rows.filter((r) => r.t), (r) => r.t!.toISOString().slice(0, 10)))
    .map(([day, list]) => ({ day, cost: sum(list.map((r) => r.cost)) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  let trend: Report['trend'] = null;
  if (byDay.length > 1) {
    const busiest = byDay.reduce((a, b) => (b.cost > a.cost ? b : a));
    const avg = (list: typeof byDay) => sum(list.map((d) => d.cost)) / list.length;
    // first week vs last week, only when there are two full weeks to compare
    const change = byDay.length >= 14 ? avg(byDay.slice(-7)) / (avg(byDay.slice(0, 7)) || 1) - 1 : null;
    trend = { perDay: total / days, busiestDay: busiest.day, busiestCost: busiest.cost, change };
  }
  return {
    monthly,
    low: combine(monthly, findings.map((f) => f.low ?? 0)),
    high: combine(monthly, findings.map((f) => f.high ?? 0)),
    days,
    requests,
    detail,
    cats,
    byPartLabel: splitBy === 'feature' ? 'part of your app' : splitBy === 'project' ? 'project or API key' : 'AI model',
    byDay,
    trend,
    byPart: Object.entries(groupBy(rows, partOf))
      .map(([name, v]) => ({ name, cost: sum(v.map((r) => r.cost)) * toMonth }))
      .sort((a, b) => b.cost - a.cost),
    warnings,
    notes,
    priceListDate: PRICE_LIST_DATE,
    noDates: !hasDates,
    partial,
  };
}

/** The money-saving actions, biggest first: feeds "Where to cut costs first" */
export const topActions = (r: Report) =>
  r.cats
    .flatMap((c) => c.findings.filter((f) => (f.high ?? 0) > 0).map((f) => ({ ...f, catTitle: c.title })))
    .sort((a, b) => (b.high ?? 0) - (a.high ?? 0));
