/* Model price list: USD per 1 million tokens (standard, pay-as-you-go rates).
   Checked on 23 December 2026 against the providers' own pricing and model pages.
   Models with no current official price (Gemini 2.5 Pro and Flash, Claude 3 to 3.7) are left out on
   purpose: the report calls them unknown instead of guessing.
   The report shows this date to the visitor. */
export const PRICE_LIST_DATE = '23 December 2026';

export type Price = {
  id: string;
  label: string;
  input: number;
  output: number;
  tier: 'premium' | 'standard' | 'budget';
  /** The model suggested for easy questions */
  cheaper?: string;
  /** Some models charge more when one request is very long */
  long?: { over: number; input: number; output: number };
};

// Google has announced that Gemini 3.8 Flash doubles in price on 1 January 2027
const flash38 = new Date() >= new Date('2027-01-01') ? { input: 1.5, output: 7.5 } : { input: 0.75, output: 3.75 };

export const PRICES: Price[] = [
  // Claude. The plain ids are the current versions; older versions have their own rows.
  { id: 'claude-opus', label: 'Claude Opus', input: 4, output: 20, tier: 'premium', cheaper: 'claude-haiku' },
  { id: 'claude-opus-4.5', label: 'Claude Opus 4.5 – 5', input: 5, output: 25, tier: 'premium', cheaper: 'claude-haiku' },
  { id: 'claude-opus-4', label: 'Claude Opus 4 – 4.1', input: 15, output: 75, tier: 'premium', cheaper: 'claude-haiku' },
  { id: 'claude-sonnet', label: 'Claude Sonnet', input: 2, output: 10, tier: 'standard', cheaper: 'claude-haiku' },
  { id: 'claude-sonnet-4', label: 'Claude Sonnet 4 – 4.6', input: 3, output: 15, tier: 'standard', cheaper: 'claude-haiku' },
  { id: 'claude-haiku', label: 'Claude Haiku', input: 0.1, output: 0.5, tier: 'budget', long: { over: 100_000, input: 0.5, output: 2.5 } },
  { id: 'claude-haiku-4', label: 'Claude Haiku 4.5', input: 1, output: 5, tier: 'budget' },
  // OpenAI
  { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', input: 8, output: 40, tier: 'premium', cheaper: 'gpt-6-luna' },
  { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', input: 2, output: 10, tier: 'standard', cheaper: 'gpt-6-luna' },
  { id: 'gpt-6-luna', label: 'GPT-6 Luna', input: 0.1, output: 0.5, tier: 'budget' },
  { id: 'gpt-4o-mini', label: 'GPT-4o mini', input: 0.15, output: 0.6, tier: 'budget' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', input: 0.4, output: 1.6, tier: 'budget' },
  { id: 'gpt-4.1', label: 'GPT-4.1', input: 2.0, output: 8.0, tier: 'premium', cheaper: 'gpt-6-luna' },
  { id: 'gpt-4o', label: 'GPT-4o', input: 2.5, output: 10.0, tier: 'premium', cheaper: 'gpt-6-luna' },
  { id: 'gpt-4-turbo', label: 'GPT-4 Turbo', input: 10.0, output: 30.0, tier: 'premium', cheaper: 'gpt-6-luna' },
  { id: 'gpt-4', label: 'GPT-4', input: 30.0, output: 60.0, tier: 'premium', cheaper: 'gpt-6-luna' },
  { id: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo', input: 0.5, output: 1.5, tier: 'budget' },
  // Google
  { id: 'gemini-3.1-pro', label: 'Gemini 3.1 Pro', input: 2, output: 12, tier: 'premium', cheaper: 'gemini-3.5-flash-lite', long: { over: 200_000, input: 4, output: 18 } },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', ...flash38, tier: 'standard' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', input: 0.3, output: 2.5, tier: 'budget' },
];

export const priceById = (id: string) => PRICES.find((p) => p.id === id) ?? null;

// Removes what does not change the price: a provider prefix ("openai/", "us.anthropic."), a release date or "-latest"
const baseId = (model: string) =>
  model
    .toLowerCase()
    .trim()
    .replace(/^.*\//, '')
    .replace(/^(?:(?:us|eu|apac|global)\.)?anthropic\./, '')
    .replace(/-v\d+:\d+$/, '')
    .replace(/(?:[-@]20\d{6}|-20\d\d-\d\d-\d\d|-(?:0[1-9]|1[0-2])[0-3]\d|-latest)$/, '');

// Claude names put the version before or after the family: claude-3-5-sonnet, claude-sonnet-4-5.
// The whole name must match, so an unfamiliar variant is never given another model's price.
function claudeId(n: string): string | null {
  const after = n.match(/^claude-(opus|sonnet|haiku)(?:-(\d)(?:-(\d))?)?$/);
  const before = n.match(/^claude-(\d)(?:-(\d))?-(opus|sonnet|haiku)$/);
  if (!after && !before) return null;
  const [family, major, minor] = after ? [after[1], after[2], after[3]] : [before![3], before![1], before![2]];
  const base = `claude-${family}`;
  if (!major) return base;
  const version = Number(major) + Number(minor ?? 0) / 10;
  if (version >= 6 || version < 4) return null; // newer than our price list, or retired with no official price
  if (family === 'opus') return version >= 5.5 ? base : version >= 4.5 ? `${base}-4.5` : `${base}-4`;
  if (family === 'sonnet') return version >= 5 ? base : `${base}-4`;
  return version >= 5 ? base : `${base}-4`;
}

/** Exact model ids only (plus date suffixes): "gpt-4.1-nano" is unknown, not priced as gpt-4.1 */
export function findPrice(model: string): Price | null {
  const n = baseId(model);
  if (n.startsWith('claude-')) return priceById(claudeId(n.replace(/\./g, '-')) ?? '');
  return priceById(n);
}

/** Cost in USD of the tokens in one row. "count" is how many requests the row covers. */
export function tokenCost(p: Price, inTok: number, outTok: number, count = 1) {
  const rate = p.long && inTok / count > p.long.over ? p.long : p;
  return (inTok * rate.input + outTok * rate.output) / 1e6;
}
