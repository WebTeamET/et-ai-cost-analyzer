/* Model price list: USD per 1 million tokens.
   PLACEHOLDER VALUES: check every price against the provider pricing pages before launch,
   then update PRICE_LIST_DATE. The report shows this date to the visitor. */
export const PRICE_LIST_DATE = '2026-12-21 (to confirm)';

export type Price = {
  id: string;
  label: string;
  input: number;
  output: number;
  tier: 'premium' | 'standard' | 'budget';
  /** The model suggested for easy questions */
  cheaper?: string;
};

export const PRICES: Price[] = [
  { id: 'claude-opus', label: 'Claude Opus', input: 15.0, output: 75.0, tier: 'premium', cheaper: 'claude-haiku' },
  { id: 'claude-sonnet', label: 'Claude Sonnet', input: 3.0, output: 15.0, tier: 'standard', cheaper: 'claude-haiku' },
  { id: 'claude-haiku', label: 'Claude Haiku', input: 0.8, output: 4.0, tier: 'budget' },
  { id: 'gpt-4o-mini', label: 'GPT-4o mini', input: 0.15, output: 0.6, tier: 'budget' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', input: 0.4, output: 1.6, tier: 'budget' },
  { id: 'gpt-4.1', label: 'GPT-4.1', input: 2.0, output: 8.0, tier: 'premium', cheaper: 'gpt-4.1-mini' },
  { id: 'gpt-4o', label: 'GPT-4o', input: 2.5, output: 10.0, tier: 'premium', cheaper: 'gpt-4o-mini' },
  { id: 'gpt-4-turbo', label: 'GPT-4 Turbo', input: 10.0, output: 30.0, tier: 'premium', cheaper: 'gpt-4o-mini' },
  { id: 'gpt-4', label: 'GPT-4', input: 30.0, output: 60.0, tier: 'premium', cheaper: 'gpt-4o-mini' },
  { id: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo', input: 0.5, output: 1.5, tier: 'budget' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', input: 1.25, output: 10.0, tier: 'premium', cheaper: 'gemini-2.5-flash' },
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', input: 0.3, output: 2.5, tier: 'budget' },
];

/** Longest matching id wins, so "gpt-4o-mini-2024" matches gpt-4o-mini, not gpt-4o */
export function findPrice(model: string): Price | null {
  const n = model.toLowerCase();
  let best: Price | null = null;
  for (const p of PRICES) {
    const hit = n.includes(p.id) || (p.id.startsWith('claude-') && n.includes(p.id.slice(7)));
    if (hit && (!best || p.id.length > best.id.length)) best = p;
  }
  return best;
}

export const priceById = (id: string) => PRICES.find((p) => p.id === id) ?? null;
