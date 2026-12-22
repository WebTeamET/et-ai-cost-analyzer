/* Turns spend-by-part into chart slices. Shared by the page and the PDF. */

// Gold first (costs the most), then ink and greys; neighbours stay easy to tell apart
export const SLICE_COLORS = ['#eda800', '#141414', '#8a8f98', '#f6d27a', '#4b5058', '#c9ccd3'];
const OTHER_COLOR = '#e7e8eb';
const MAX_SLICES = 5;

const ACRONYMS = new Set(['faq', 'api', 'ai', 'sms', 'seo', 'crm', 'pdf', 'id']);

/** "room_availability" → "Room availability", "faq" → "FAQ" */
export const humanize = (s: string) => {
  const t = s.replace(/[_-]+/g, ' ').trim();
  if (!t) return 'Unknown';
  const words = t.split(/\s+/).map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w));
  const out = words.join(' ');
  return out[0].toUpperCase() + out.slice(1);
};

export type Slice = { name: string; label: string; cost: number; pct: number; share: string; color: string };

export function moneySlices(data: { name: string; cost: number }[]) {
  const total = data.reduce((s, d) => s + d.cost, 0) || 1;
  const top = data.slice(0, MAX_SLICES);
  const rest = data.slice(MAX_SLICES).reduce((s, d) => s + d.cost, 0);
  const rows = rest > 0 ? [...top, { name: 'Other', cost: rest }] : top;
  const slices: Slice[] = rows.map((d, i) => {
    const pct = (d.cost / total) * 100;
    return {
      name: d.name,
      label: humanize(d.name),
      cost: d.cost,
      pct,
      share: pct < 1 ? '<1%' : `${Math.round(pct)}%`,
      color: d.name === 'Other' && rest > 0 && i === rows.length - 1 ? OTHER_COLOR : SLICE_COLORS[i % SLICE_COLORS.length],
    };
  });
  return { slices, total };
}
