/* Rough monthly cost for visitors who have no usage file. One formula, and every input is shown to them:
   questions a month × (tokens sent × input price + tokens answered × output price). */
import { priceById, tokenCost } from './prices';

// Only current models whose price is confirmed on the provider's pricing page
export const ESTIMATE_MODELS = ['claude-opus', 'claude-sonnet', 'claude-haiku', 'gpt-6.3-astra', 'gpt-6.1-sol', 'gpt-6-luna', 'gemini-3.1-pro', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
export const PRICES_CHECKED = '23 December 2026';

// Typical sizes we assume. A token is a piece of a word: 100 tokens is about 75 English words.
export const SENT = [
  { tokens: 100, label: 'Only the customer\u2019s question' },
  { tokens: 1000, label: 'The question and our instructions' },
  { tokens: 4000, label: 'The question, instructions and documents or chat history' },
];
export const ANSWER = [
  { tokens: 100, label: 'Short: a few lines' },
  { tokens: 400, label: 'Medium: a few paragraphs' },
  { tokens: 1000, label: 'Long: a page or more' },
];

export function estimate(modelId: string, questions: number, sent: number, answer: number) {
  const price = priceById(modelId);
  if (!price || !(questions > 0)) return null;
  const month = (p: NonNullable<typeof price>) => questions * tokenCost(p, sent, answer);
  const cheaper = price.cheaper ? priceById(price.cheaper) : null;
  return { price, monthly: month(price), cheaper: cheaper ? { label: cheaper.label, monthly: month(cheaper) } : null };
}
