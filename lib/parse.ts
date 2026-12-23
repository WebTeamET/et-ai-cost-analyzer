/* Reading CSV/JSON files and matching columns. Runs in the browser. */
import { findPrice, tokenCost, type Price } from './prices';

/** An error whose message is written for visitors. Anything else is technical and is never shown. */
export class VisitorError extends Error {}

export const MAX_FILE_MB = 50;
export const MAX_ROWS = 500_000;

export type RawRow = Record<string, unknown>;

export type FieldKey = 'time' | 'end' | 'model' | 'inTok' | 'outTok' | 'cost' | 'latency' | 'status' | 'key' | 'feature' | 'requests' | 'session' | 'feedback' | 'clicked' | 'converted' | 'step' | 'project';
export type Mapping = Partial<Record<FieldKey, string>>;

// Column names we recognise (after lower-casing and replacing symbols with _)
export const FIELDS: Record<FieldKey, { label: string; required: boolean; names: string[] }> = {
  time: { label: 'Date / time', required: false, names: ['timestamp', 'start_time', 'time', 'date', 'created_at', 'request_created_at', 'created', 'datetime'] },
  // End time: used to work out response time when there is no latency column (e.g. LangSmith)
  end: { label: 'End time', required: false, names: ['end_time', 'completed_at', 'response_created_at'] },
  model: { label: 'AI model', required: true, names: ['model', 'model_name', 'ls_model_name', 'provided_model_name', 'model_id', 'engine'] },
  inTok: { label: 'Input tokens', required: true, names: ['input_tokens', 'prompt_tokens', 'tokens_in', 'prompt_token_count', 'n_context_tokens_total', 'input'] },
  outTok: { label: 'Output tokens', required: true, names: ['output_tokens', 'completion_tokens', 'tokens_out', 'completion_token_count', 'n_generated_tokens_total', 'output'] },
  cost: { label: 'Cost (USD)', required: false, names: ['cost', 'cost_usd', 'total_cost', 'calculated_total_cost', 'total_cost_usd'] }, // not "price"/"amount": those are usually what the customer paid
  latency: { label: 'Response time', required: false, names: ['latency_ms', 'latency', 'duration_ms', 'response_time_ms', 'response_time', 'duration'] },
  status: { label: 'Status', required: false, names: ['status', 'status_code', 'success', 'error', 'outcome', 'level'] },
  key: { label: 'Question text or ID', required: false, names: ['prompt_hash', 'request_hash', 'cache_key', 'prompt', 'input_text', 'question', 'prompt_id', 'input'] },
  feature: { label: 'Feature / page', required: false, names: ['feature', 'endpoint', 'route', 'use_case', 'task', 'function', 'tag', 'trace_name', 'run_name', 'name'] },
  // Only in daily/hourly total exports (e.g. OpenAI usage export): how many requests one row covers
  requests: { label: 'Number of requests', required: false, names: ['num_model_requests', 'num_requests', 'request_count', 'requests', 'n_requests'] },
  // Optional "were customers helped?" signals, used by the answer-quality check
  session: { label: 'Chat / session ID', required: false, names: ['session_id', 'conversation_id', 'thread_id', 'chat_id', 'session'] },
  feedback: { label: 'Customer feedback (👍/👎 or 1–5)', required: false, names: ['feedback', 'user_feedback', 'rating', 'user_rating', 'thumbs'] },
  clicked: { label: 'Clicked the suggestion', required: false, names: ['clicked', 'product_clicked', 'recommendation_clicked', 'link_clicked', 'click'] },
  converted: { label: 'Goal reached (booked, bought, solved)', required: false, names: ['converted', 'booked', 'booking_completed', 'purchased', 'added_to_cart', 'order_placed', 'resolved'] },
  // Logging tools (Langfuse, LangSmith) mix AI calls with other steps; only AI calls are kept
  step: { label: 'Step type', required: false, names: ['run_type', 'observation_type', 'type'] },
  // Dashboard exports split spend by project, workspace or API key
  project: { label: 'Project / API key', required: false, names: ['project_name', 'project', 'workspace_name', 'workspace', 'api_key_name', 'project_id', 'workspace_id', 'api_key_id', 'api_key'] },
};

// Columns that must hold numbers, so a text column (e.g. Langfuse "input") is never read as token counts
const NUMERIC: FieldKey[] = ['inTok', 'outTok', 'cost', 'latency', 'requests'];
// Short words only match a whole column name: "project_name" is not a "name" column, "start_time" is not "time".
// Exception: nested JSON like usage.input becomes "usage_input", so input/output keep suffix matching.
const GENERIC = new Set(['name', 'type', 'time', 'date', 'id', 'tag', 'task', 'function', 'route', 'level', 'error', 'success', 'session', 'click', 'rating', 'created', 'project', 'workspace', 'api_key']);
// Step types that are AI model calls
const AI_STEPS = ['llm', 'generation', 'chat', 'completion', 'chat_model'];

// One delimiter for the whole file, taken from the header line, so a ; or tab inside a value can't shift columns
function findDelimiter(text: string) {
  const header = text.slice(0, text.search(/[\r\n]|$/)).replace(/"[^"]*"/g, '');
  return [';', '\t'].reduce((best, d) => (header.split(d).length > header.split(best).length ? d : best), ',');
}

export function parseCSV(text: string): RawRow[] {
  const delimiter = findDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) rows.push(row);
      row = [];
      if (rows.length > MAX_ROWS + 1) break;
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== '')) rows.push(row);
  if (rows.length < 2) throw new VisitorError('The CSV file has no data rows.');
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i]])));
}

// One level of nesting is flattened: usage.prompt_tokens becomes usage_prompt_tokens
function flatten(obj: Record<string, unknown>, prefix = '', out: RawRow = {}): RawRow {
  for (const k in obj) {
    const v = obj[k];
    const key = prefix ? `${prefix}_${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !prefix) flatten(v as Record<string, unknown>, key, out);
    else out[key] = v;
  }
  return out;
}

export function parseJSON(text: string): RawRow[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)); // JSON Lines
  }
  if (!Array.isArray(data) && data && typeof data === 'object') data = Object.values(data).find(Array.isArray);
  if (!Array.isArray(data) || !data.length) throw new VisitorError('We could not find a list of requests in this JSON file.');
  return data.map((r) => flatten(r as Record<string, unknown>));
}

export function parseFile(name: string, text: string): RawRow[] {
  return /\.csv$/i.test(name) ? parseCSV(text) : parseJSON(text);
}

// "promptTokens" and "prompt tokens" both become "prompt_tokens"
const norm = (h: string) => h.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

export function autoMap(headers: string[], sample: RawRow[] = []): Mapping {
  const map: Mapping = {};
  const used = new Set<string>();
  const numericEnough = (h: string) => {
    const vals = sample.map((r) => r[h]).filter((v) => v !== undefined && v !== null && v !== '');
    return !vals.length || vals.filter((v) => Number.isFinite(parseFloat(String(v)))).length / vals.length >= 0.8;
  };
  const ok = (f: FieldKey, h: string) => !used.has(h) && (!NUMERIC.includes(f) || numericEnough(h));
  for (const f of Object.keys(FIELDS) as FieldKey[]) {
    // names are in priority order: an exact match beats a "..._name" match
    let hit: string | undefined;
    for (const n of FIELDS[f].names) {
      hit = headers.find((h) => norm(h) === n && ok(f, h)) ?? (GENERIC.has(n) ? undefined : headers.find((h) => norm(h).endsWith('_' + n) && ok(f, h)));
      if (hit) break;
    }
    if (hit) { map[f] = hit; used.add(hit); }
  }
  return map;
}

export const missingFields = (map: Mapping) =>
  (Object.keys(FIELDS) as FieldKey[]).filter((f) => FIELDS[f].required && !map[f]);

/* ---------- Cleaning rows ---------- */

export type Row = {
  t: Date | null;
  model: string;
  name: string;
  price: Price | null;
  inTok: number;
  outTok: number;
  cost: number;
  /** Requests this row covers: 1 for request-level logs, more for daily totals */
  count: number;
  latency: number | null;
  failed: boolean | null;
  key: string;
  feature: string;
  session: string;
  /** 1 = good, -1 = bad, null = not rated */
  feedback: number | null;
  clicked: boolean | null;
  converted: boolean | null;
  project: string;
};

// European exports write 0,5 and 1.234,56. Only clear cases count: "1,234" alone is read as a thousand.
const isDecimalComma = (v: unknown) =>
  typeof v === 'string' && /^-?(0,\d+|\d+,(\d{1,2}|\d{4,})|\d{1,3}(\.\d{3})+,\d+)$/.test(v.replace(/[^0-9.,-]/g, ''));

function num(v: unknown, decimalComma = false) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v ?? '').trim();
  if (decimalComma && (s.includes(',') || /^[1-9]\d{0,2}(\.\d{3})+$/.test(s))) s = s.replace(/\./g, '').replace(',', '.');
  const x = parseFloat(s.replace(/[^0-9.\-eE]/g, ''));
  return Number.isFinite(x) ? x : null;
}

// 03/04/2026 style: day/month/year or month/day/year, with an optional time
const SLASH_DATE = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([ap]m)?)?/i;

/** Reads one date column. The day/month order is taken from the whole column (a number over 12 must be the day). */
function dateReader(values: unknown[]) {
  let dayFirst = false;
  let monthFirst = false;
  let unclear = false;
  for (const v of values) {
    const m = String(v ?? '').trim().match(SLASH_DATE);
    if (!m) continue;
    if (Number(m[1]) > 12) dayFirst = true;
    else if (Number(m[3]) > 12) monthFirst = true;
    else if (Number(m[1]) !== Number(m[3])) unclear = true;
  }
  // No number over 12 anywhere (or both orders appear): we can't know, so none of these dates are used
  const ambiguous = dayFirst === monthFirst && (dayFirst || unclear);

  function read(v: unknown): Date | null {
    const s = String(v ?? '').trim();
    const m = s.match(SLASH_DATE);
    if (m) {
      if (ambiguous) return null;
      const [day, month] = monthFirst ? [Number(m[3]), Number(m[1])] : [Number(m[1]), Number(m[3])];
      const year = m[4].length === 2 ? 2000 + Number(m[4]) : Number(m[4]);
      const hour = m[8] ? (Number(m[5]) % 12) + (m[8].toLowerCase() === 'pm' ? 12 : 0) : Number(m[5] ?? 0);
      const d = new Date(Date.UTC(year, month - 1, day, hour, Number(m[6] ?? 0), Number(m[7] ?? 0)));
      return d.getUTCDate() === day && d.getUTCMonth() === month - 1 ? d : null;
    }
    let d: Date;
    if (/^\d+(\.\d+)?$/.test(s)) {
      // Unix timestamps in seconds, milliseconds, microseconds or nanoseconds. Other bare numbers are not dates.
      const digits = s.split('.')[0].length;
      const perMs = ({ 10: 0.001, 13: 1, 16: 1000, 19: 1e6 } as Record<number, number>)[digits];
      if (!perMs) return null;
      d = new Date(Number(s) / perMs);
    } else d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return { read, ambiguous };
}

function isFailed(v: unknown): boolean | null {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).toLowerCase().trim();
  if (/^\d{3}$/.test(s)) return Number(s) >= 400;
  if (['error', 'failed', 'fail', 'false', 'timeout', 'cancelled', 'rate_limited'].includes(s)) return true;
  if (['success', 'ok', 'completed', 'true', 'done', 'default', 'info'].includes(s)) return false;
  return null;
}

function yesNo(v: unknown): boolean | null {
  const s = String(v ?? '').toLowerCase().trim();
  if (['true', 'yes', 'y', '1'].includes(s)) return true;
  if (['false', 'no', 'n', '0'].includes(s)) return false;
  return null;
}

// Thumbs (up/down, 👍/👎, 1/-1) or a 1–5 rating (4–5 good, 1–2 bad, 3 neutral)
function feedbackScore(v: unknown, fiveScale: boolean): number | null {
  const s = String(v ?? '').toLowerCase().trim();
  if (!s) return null;
  if (['👍', 'up', 'thumbs_up', 'positive', 'good', 'like', 'helpful'].includes(s)) return 1;
  if (['👎', 'down', 'thumbs_down', 'negative', 'bad', 'dislike', 'not_helpful'].includes(s)) return -1;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  if (fiveScale) return n >= 4 ? 1 : n <= 2 ? -1 : null;
  return n > 0 ? 1 : -1;
}

// Never show a full API key: "sk-proj-abc…xyz9" style values keep only the last 4 characters
export const maskKey = (v: string) => (/^(sk|key|api)[-_]/i.test(v) && v.length > 16 ? `${v.slice(0, 3)}…${v.slice(-4)}` : v);

// Question text can be a list of chat messages (JSON); compare it as text
const keyText = (v: unknown) => (v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')).trim().toLowerCase();

function durationMs(start: Date, end: Date | null) {
  const ms = (end?.getTime() ?? NaN) - start.getTime();
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export type Cleaned = {
  rows: Row[];
  /** Small print for "Good to know" */
  notes: string[];
  /** Shown at the top of the report: something is missing from the figures */
  warnings: string[];
  unpriced: number;
  unknownModels: string[];
  /** Columns that had values we could not read */
  badColumns: string[];
};

export function cleanRows(raw: RawRow[], map: Mapping): Cleaned {
  const notes: string[] = [];
  const warnings: string[] = [];
  let bad = 0;
  let unknown = 0;
  const unknownModels = new Set<string>();
  const badColumns = new Set<string>();
  const rows: Row[] = [];
  const get = (r: RawRow, f: FieldKey) => (map[f] ? r[map[f]!] : undefined);
  // A feedback column with values above 1 is a 1–5 rating, not thumbs
  const fiveScale = !!map.feedback && raw.some((r) => Number(get(r, 'feedback')) > 1);
  const comma = (['cost', 'latency', 'inTok', 'outTok'] as FieldKey[]).some((f) => !!map[f] && raw.some((r) => isDecimalComma(get(r, f))));
  const dates = dateReader(map.time ? raw.map((r) => get(r, 'time')) : []);
  const endDates = dateReader(map.end ? raw.map((r) => get(r, 'end')) : []);
  let badDates = 0;

  let otherSteps = 0;
  for (const r of raw) {
    if (map.step) {
      const step = String(get(r, 'step') ?? '').toLowerCase().trim();
      if (step && !AI_STEPS.includes(step)) { otherSteps++; continue; }
    }
    const inTok = num(get(r, 'inTok'), comma);
    const outTok = num(get(r, 'outTok'), comma);
    const model = String(get(r, 'model') ?? '').trim();
    if (inTok === null || outTok === null || !model || inTok < 0 || outTok < 0) {
      bad++;
      if (!model) badColumns.add(map.model!);
      if (inTok === null || inTok < 0) badColumns.add(map.inTok!);
      if (outTok === null || outTok < 0) badColumns.add(map.outTok!);
      continue;
    }
    const price = findPrice(model);
    let cost = map.cost ? num(get(r, 'cost'), comma) : null;
    const count = Math.max(1, Math.round(num(get(r, 'requests'), comma) ?? 1));
    if (cost === null && price) cost = tokenCost(price, inTok, outTok, count);
    if (cost === null) { unknown++; unknownModels.add(model); continue; }
    const t = map.time ? dates.read(get(r, 'time')) : null;
    if (!t && String(get(r, 'time') ?? '').trim()) badDates++;
    rows.push({
      t,
      model,
      name: price ? price.label : model,
      price,
      inTok,
      outTok,
      cost,
      count,
      latency: map.latency ? num(get(r, 'latency'), comma) : map.end && t ? durationMs(t, endDates.read(get(r, 'end'))) : null,
      failed: map.status ? isFailed(get(r, 'status')) : null,
      key: map.key ? keyText(get(r, 'key')) : '',
      feature: map.feature ? String(get(r, 'feature') ?? '').trim() : '',
      session: map.session ? String(get(r, 'session') ?? '').trim() : '',
      feedback: map.feedback ? feedbackScore(get(r, 'feedback'), fiveScale) : null,
      clicked: map.clicked ? yesNo(get(r, 'clicked')) : null,
      converted: map.converted ? yesNo(get(r, 'converted')) : null,
      project: map.project ? maskKey(String(get(r, 'project') ?? '').trim()) : '',
    });
  }
  // One session value for every row is a project ID (e.g. LangSmith), not a chat ID: ignore it
  if (map.session && rows.length > 20 && new Set(rows.map((r) => r.session)).size === 1) rows.forEach((r) => (r.session = ''));
  if (otherSteps) notes.push(`We kept the AI model calls and left out ${otherSteps.toLocaleString('en-US')} other steps (tools, chains, spans) that don't use tokens.`);
  if (bad) notes.push(`${bad.toLocaleString('en-US')} rows were skipped because the model or token counts were missing.`);
  const names = [...unknownModels].map((m) => (m.length > 40 ? m.slice(0, 40) + '…' : m));
  if (unknown) {
    const list = names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '');
    warnings.push(`${unknown.toLocaleString('en-US')} of ${(rows.length + unknown).toLocaleString('en-US')} rows use models we don't have prices for (${list}). They are not included in any figure in this report.`);
  }
  // A period worked out from only some of the dates would be wrong, so drop them all if too many are unreadable
  if (dates.ambiguous) {
    rows.forEach((r) => (r.t = null));
    warnings.push('We could not tell whether your dates are day/month or month/day (for example 03/04), so we did not use them and the whole file is counted as one month. Export dates like 2026-04-03 to see your real period.');
  } else if (badDates > rows.length * 0.1) {
    rows.forEach((r) => (r.t = null));
    warnings.push(`We could not read the dates in column "${map.time!.slice(0, 40)}", so we did not use them and the whole file is counted as one month.`);
  } else if (badDates) notes.push(`${badDates.toLocaleString('en-US')} rows have a date we could not read. Their cost is counted, but they are left out of the daily figures.`);

  // Response time: if the typical value is under 50, the column is in seconds
  const lat = rows.map((r) => r.latency).filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (lat.length && lat[Math.floor(lat.length / 2)] < 50) rows.forEach((r) => { if (r.latency !== null) r.latency *= 1000; });
  return { rows, notes, warnings, unpriced: unknown, unknownModels: names, badColumns: [...badColumns] };
}

/** Why no report can be shown (so no money figure appears), or null when there is enough to show one */
export function whyNoReport({ rows, unpriced, unknownModels, badColumns }: Cleaned, map: Mapping): string | null {
  const quoted = (list: string[]) => list.slice(0, 4).map((x) => `"${x}"`).join(', ');
  if (rows.length >= 10) {
    if (rows.some((r) => r.cost > 0)) return null;
    return `We found no cost above zero${map.cost ? ` in column "${map.cost}"` : ''}, so we show no figures. Check the columns below.`;
  }
  const why = [`We could read and price only ${rows.length} rows (we need at least 10), so we show no figures.`];
  if (unpriced) why.push(`We don't have prices for these models: ${quoted(unknownModels)}.`);
  if (badColumns.length) why.push(`We could not read some values in these columns: ${quoted(badColumns)}.`);
  why.push('Check the columns below, or compare with our sample files.');
  return why.join(' ');
}
