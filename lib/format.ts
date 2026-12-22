/* Money display, shared by the page and the PDF so both show the same numbers. */
export const USD_TO_INR = 85; // approximate rate, update before launch

export type Currency = 'USD' | 'INR';
export type Period = 'month' | 'year';
export type View = { cur: Currency; per: Period };

export function money(usdMonthly: number, view: View, withPeriod = false) {
  let v = usdMonthly * (view.per === 'year' ? 12 : 1);
  if (view.cur === 'INR') v *= USD_TO_INR;
  const digits = v < 10 ? 2 : 0;
  const s = v.toLocaleString(view.cur === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency: view.cur,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return s + (withPeriod ? (view.per === 'year' ? ' a year' : ' a month') : '');
}

/** "$150 – $300 a month", or one amount when both ends round the same */
export function moneyRange(low: number, high: number, view: View, withPeriod = false) {
  const a = money(low, view), b = money(high, view);
  const period = withPeriod ? (view.per === 'year' ? ' a year' : ' a month') : '';
  return (a === b ? a : `${a} – ${b}`) + period;
}

export const CONTACT_URL = 'https://encircle-ai.vercel.app/pages/contact.html';

/** The "Good to know" list: same wording on screen and in the PDF */
export function limitNotes(notes: string[], priceListDate: string, view: View) {
  return [
    ...notes,
    'Savings are shown as a range because each fix depends on things your data can\'t show. Each note explains the range. Test every change before rolling it out.',
    "Your data shows cost and speed, not whether the AI's answers were right.",
    `Costs use our price list from ${priceListDate}.${view.cur === 'INR' ? ` ₹${USD_TO_INR} = $1 (approximate).` : ''} Discounts you agreed with your AI provider are not included.`,
    'Some fixes overlap, so the total saving is less than adding up each category.',
    'This tool never connects to or changes your AI app.',
  ];
}

/** The AI quality review offer shown in the answer-quality check (screen and PDF) */
export const reviewOffer = (source: string) => ({
  title: 'Want to know exactly what went wrong?',
  text: `Usage data can't show whether answers were right. Our team reviews 100 real chats against ${source} and tells you exactly what to fix.`,
  button: 'Request an AI quality review',
  url: `${CONTACT_URL}?service=ai-quality-review`,
});
