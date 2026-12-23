/* Turns spend-by-part into chart slices. Shared by the page and the PDF. */

// Gold first (costs the most), then ink and greys; neighbours stay easy to tell apart
// Encircle theme: gold, ink, then the orange → deep red scale from encircle-ai.vercel.app (--s2, --s3, --s5)
export const SLICE_COLORS = ['#eda800', '#141414', '#f28c1e', '#f6d27a', '#e8521c', '#7e1414'];
const OTHER_COLOR = '#e7e3da';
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

/** At most 8 groups, with the rest summed into the last one, so the PDF adds up to the same total as the screen */
export function compactParts(data: { name: string; cost: number }[]) {
  if (data.length <= 8) return data;
  return [...data.slice(0, 7), { name: 'Other', cost: data.slice(7).reduce((s, d) => s + d.cost, 0) }];
}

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
