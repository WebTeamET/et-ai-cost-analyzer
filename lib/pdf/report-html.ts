/* Builds the PDF page as one self-contained HTML string (fonts and logo inlined).
   Every text value is escaped: the report comes from the visitor's browser. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { topActions, pct, BUSINESS, type BizType, type Report, type Status } from '../analyse';
import { money, moneyRange, limitNotes, reviewOffer, CONTACT_URL, type View } from '../format';
import { moneySlices } from '../slices';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const CHIP: Record<Status, (low: number, high: number, v: View) => string> = {
  loss: (lo, hi, v) => `<span class="chip loss">Possible saving ${moneyRange(lo, hi, v, true)}</span>`,
  warn: () => '<span class="chip warn">Needs attention</span>',
  ok: () => '<span class="chip ok">All good</span>',
  skip: () => '<span class="chip skip">Not checked</span>',
};

function reviewHtml(source: string) {
  const o = reviewOffer(source);
  return `<div class="review"><b>${esc(o.title)}</b><p>${esc(o.text)} <a href="${esc(o.url)}">${esc(o.button)} →</a></p></div>`;
}

async function asset(rel: string, encoding: 'base64' | 'utf8') {
  try {
    return await readFile(path.join(process.cwd(), 'public', rel), encoding);
  } catch {
    return ''; // PDF still renders with system fonts / no logo
  }
}

export async function reportHtml(r: Report, view: View, bizLabel: string, bizType: BizType = 'general') {
  const [inter, logo] = await Promise.all([asset('fonts/inter-latin.woff2', 'base64'), asset('logo-dark.svg', 'utf8')]);
  const lowShare = r.monthly ? r.low / r.monthly : 0;
  const highShare = r.monthly ? r.high / r.monthly : 0;
  const actions = topActions(r);
  const { slices } = moneySlices(r.byPart);
  const costs = r.partial ? 'The AI requests we could price cost about' : 'Your AI costs about';
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>AI Cost Report</title>
<style>
${inter ? `@font-face{font-family:Inter;font-weight:400 800;src:url(data:font/woff2;base64,${inter}) format("woff2");}` : ''}
*{box-sizing:border-box}body{margin:0;font-family:Inter,Arial,sans-serif;color:#141414;font-size:11pt;line-height:1.5}
h1,h2,h3,p{margin:0}.gold{color:#8d6500}
.head{display:flex;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:2px solid #eda800}
.head svg{width:110px;height:auto}.head small{color:#4b5058;text-align:right}
.label{margin-top:22px;color:#8d6500;font-size:9pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
.answer{margin-top:8px;font-size:22pt;font-weight:800;letter-spacing:-.03em;line-height:1.2}.answer .save{color:#bf000f}
.split{margin-top:14px;display:flex;height:14px;border-radius:99px;overflow:hidden;background:#eee}
.need{background:#141414}.waste{background:#eda800}.maybe{background:#fbe3a3}
.warn{margin-top:10px;padding:8px 11px;border-radius:8px;background:#fff7ed;color:#9f2d00;font-size:10pt}
.legend{margin-top:6px;color:#4b5058;font-size:9.5pt}
h2{break-after:avoid;margin-top:28px;}
.new-page{break-before:page;margin-top:0}
h2{font-size:15pt;font-weight:800;letter-spacing:-.02em}
.sub{color:#4b5058;font-size:10pt;margin-top:2px}
ol{margin:10px 0 0;padding:0;list-style:none;counter-reset:a}
ol li{counter-increment:a;display:flex;align-items:center;gap:12px;padding:9px 12px;border:1px solid #e7e3da;border-radius:10px;margin-bottom:6px;break-inside:avoid}
ol li::before{content:counter(a);flex:none;width:24px;height:24px;border-radius:50%;background:#eda800;text-align:center;line-height:24px;font-weight:800}
ol li div{flex:1}ol li small{display:block;color:#4b5058;font-size:9pt}
.amount{color:#016630;font-weight:700;white-space:nowrap}
.cat{margin-top:12px;border:1px solid #e7e3da;border-radius:12px;padding:12px 14px;break-inside:avoid}
.cat-head{display:flex;justify-content:space-between;align-items:center;gap:10px}
.cat-head b{font-size:12pt}.cat-head small{display:block;color:#4b5058;font-size:9pt}
.chip{padding:3px 10px;border-radius:99px;font-size:9pt;font-weight:700;white-space:nowrap}
.chip.loss{background:#fef2f2;color:#bf000f}.chip.warn{background:#fff7ed;color:#9f2d00}
.chip.ok{background:#ecfdf3;color:#016630}.chip.skip{background:#f5f6f8;color:#4b5058}
.qa{margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:6px}
.qa div{padding:9px 11px;border-radius:8px;background:#f5f6f8;font-size:10pt}
.qa h3{font-size:8.5pt;color:#4b5058;font-weight:700;margin-bottom:3px}
.qa .money{background:#fef2f2}.qa .money p{color:#bf000f;font-size:15pt;font-weight:800}
.qa .fix{background:#ecfdf3}.qa .fix h3{color:#016630}
.note{margin-top:6px;color:#4b5058;font-size:9pt}
.msg{margin-top:8px;padding:8px 11px;border-radius:8px;background:#f5f6f8;color:#4b5058;font-size:10pt}.msg.ok{background:#ecfdf3;color:#016630}
.stack{margin-top:10px;display:flex;height:14px;border-radius:99px;overflow:hidden;gap:2px}
.bar{display:grid;grid-template-columns:1fr 60px 90px;gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid #eeece6;font-size:10pt}
.bar i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:8px}.bar .share{color:#4b5058;text-align:right}.bar b{text-align:right}
ul{margin:8px 0 0;padding-left:18px;color:#4b5058;font-size:9.5pt}
.days{margin-top:10px;display:flex;align-items:flex-end;gap:2px;height:62px}.days i{flex:1;border-radius:2px 2px 0 0}
.review{margin-top:10px;padding:10px 12px;border:1px dashed #e2c675;border-radius:8px;background:#fffaf0;font-size:9.5pt}.review p{margin-top:2px;color:#4b5058}.review a{color:#8d6500;font-weight:700}
.cta{margin-top:26px;padding:18px 20px;border-radius:12px;background:#111;color:#fff;break-inside:avoid}
.cta b{font-size:13pt;font-weight:700}.cta p{margin-top:4px;font-size:10pt;color:#cfcfcf}.cta a{color:#eda800;font-weight:700}
</style></head><body>
<div class="head">${logo}<small>AI Cost Report<br>${esc(today)} · ${esc(bizLabel)}</small></div>

<p class="label">Your result</p>
<h1 class="answer">${
    r.high > 0
      ? `${costs} ${esc(money(r.monthly, view, true))}. You could possibly save <span class="save">${esc(moneyRange(r.low, r.high, view, true))}</span> (${pct(lowShare)} – ${pct(highShare)}).`
      : `${costs} ${esc(money(r.monthly, view, true))}. We did not find clear money waste.`
  }</h1>
<div class="split"><div class="need" style="width:${((1 - highShare) * 100).toFixed(1)}%"></div><div class="maybe" style="width:${((highShare - lowShare) * 100).toFixed(1)}%"></div><div class="waste" style="width:${(lowShare * 100).toFixed(1)}%"></div></div>
<p class="legend">Black: money you need · Light gold: possible saving · Gold: likely saving, at least ${esc(money(r.low, view))} · ${r.noDates ? 'No usable dates: the file is counted as one month' : `Based on ${Math.round(r.days)} days of data`}</p>
${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}

<h2>Where to cut costs <span class="gold">first</span></h2>
<p class="sub">The biggest savings, in order. Start at the top.</p>
${actions.length ? `<ol>${actions.map((a) => `<li><div><b>${esc(a.action)}</b><small>${esc(a.catTitle)}</small></div><span class="amount">Save ${esc(moneyRange(a.low!, a.high!, view, true))}</span></li>`).join('')}</ol>` : '<p class="msg ok">No clear money waste found in your data.</p>'}

<h2 class="new-page">Your report <span class="gold">by category</span></h2>
${r.cats
  .map(
    (c) => `<div class="cat">
  <div class="cat-head"><div><b>${esc(c.title)}</b><small>${esc(c.question)}</small></div>${CHIP[c.status](c.low, c.high, view)}</div>
  ${c.skipReason ? `<p class="msg">${esc(c.skipReason)}</p>` : ''}
  ${c.okText ? `<p class="msg ok">${esc(c.okText)}</p>` : ''}
  ${c.findings
    .map(
      (f) => `<div class="qa">
    <div><h3>What is happening</h3><p>${esc(f.what)}</p></div>
    <div><h3>Where we found it</h3><p>${esc(f.where)}</p></div>
    <div class="${f.high ? 'money' : ''}"><h3>${f.high ? 'Possible saving' : 'What you gain by fixing it'}</h3><p>${f.high ? esc(moneyRange(f.low ?? 0, f.high, view, true)) : esc(f.benefit)}</p></div>
    <div class="fix"><h3>How to reduce it</h3><p>${esc(f.fix)}</p></div>
  </div><p class="note">Note: ${esc(f.note)}</p>`,
    )
    .join('')}
  ${c.id === 'quality' ? reviewHtml(BUSINESS[bizType].quality.source) : ''}
</div>`,
  )
  .join('')}

<h2>Where your money <span class="gold">goes</span></h2>
<p class="sub">Your spend by ${esc(r.byPartLabel)}, most expensive first.</p>
<div class="stack">${slices.map((p) => `<div style="width:${p.pct.toFixed(2)}%;background:${p.color}"></div>`).join('')}</div>
${slices
  .map((p) => `<div class="bar"><span><i style="background:${p.color}"></i>${esc(p.label)}</span><span class="share">${esc(p.share)}</span><b>${esc(money(p.cost, view))}</b></div>`)
  .join('')}

${r.trend && r.byDay.length > 1 ? `<h2>Spend over <span class="gold">time</span></h2>
<p class="sub">Average ${esc(money(r.trend.perDay, { ...view, per: 'month' }))} a day. Busiest day ${esc(new Date(r.trend.busiestDay + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }))} (${esc(money(r.trend.busiestCost, { ...view, per: 'month' }))}).${r.trend.change !== null ? ` From the first week to the last, spend went ${Math.abs(r.trend.change) < 0.05 ? 'about the same' : `${r.trend.change > 0 ? 'up' : 'down'} ${pct(Math.abs(r.trend.change))}`}.` : ''}</p>
<div class="days">${(() => { const mx = Math.max(...r.byDay.map((d) => d.cost)) || 1; return r.byDay.map((d) => `<i style="height:${Math.max(2, (d.cost / mx) * 60).toFixed(1)}px;background:${d.day === r.trend!.busiestDay ? 'linear-gradient(#e8521c,#f9b233)' : 'linear-gradient(#f9cf6a,#fbe3a3)'}"></i>`).join(''); })()}</div>` : ''}

<h2>Good to know</h2>
<ul>${limitNotes(r.notes, r.priceListDate, view).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>

<div class="cta"><b>Want us to fix these for you?</b><p>Encircle Technologies can make these changes, test them safely and keep your AI costs down every month. Book a free call: <a href="${CONTACT_URL}">${CONTACT_URL.replace('https://', '')}</a></p></div>
</body></html>`;
}
