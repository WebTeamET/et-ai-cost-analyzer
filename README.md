# AI Cost Check (AI Cost & Performance Analyzer)

A free tool for the Encircle website. A business uploads its AI usage file (CSV or JSON) and sees, in plain words, where its AI app wastes money, where it is slow and how to fix each problem.

## How it works

1. The visitor uploads a CSV/JSON file, or clicks **Try with sample data**.
2. The file is read and analysed **in the browser**. The raw file is never uploaded.
3. Fixed formulas check 8 categories: expensive AI for easy questions, repeated questions, message size, answer length, failed requests, speed, business checks, and warning signs that answers are not helping customers (asked again, thumbs down, no click or booking). The last one shows an "AI quality review" offer.
4. The report shows the total saving, **Where to cut costs first**, a box for each category (what is happening, where, money wasted, how to reduce it), and spend by feature.
5. **Download PDF report** sends only the calculated results (no raw rows) to `/api/report-pdf`, which renders a branded PDF with Playwright.

## Tech

| Part | Tool |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| Charts | Recharts |
| Analysis | Our own rules in `lib/analyse.ts` (no AI) |
| Prices | `lib/prices.ts` (checked 23 December 2026; Gemini 2.5 and retired Claude 3 / 3.5 prices still to confirm) |
| PDF | Playwright (`playwright-core`); `@sparticuz/chromium` on Vercel, installed Chrome locally |
| Protection | 50 MB upload limit, 500k row cap, PDF route: per-IP rate limit, body size limit, strict input check, no scripts or network in the PDF browser |
| Tests | Vitest (`tests/`) |

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000  (add #sample to open the sample report)
npm test           # import, cost formula and report tests
npm run build
```

PDF export locally uses the installed Google Chrome. To use another browser, set `CHROME_PATH` in `.env.local` (see `.env.example`).

## Deploy to Vercel

Import the folder as a Next.js project; set `ALLOW_INDEXING=true` on the live site only, then rebuild. Without it the site asks search engines not to list it. The PDF route runs on the Node.js runtime with `maxDuration = 60`.

## Before launch

- Confirm the remaining prices listed at the top of `lib/prices.ts`, then remove "(to confirm)" from `PRICE_LIST_DATE`.
- Update `USD_TO_INR` in `lib/format.ts`, or switch to a live rate.
- The PDF rate limit is in memory (per server instance). Move it to Upstash / Vercel KV for stronger protection.

## Planned later

The lead step (name, work email, consent, emailed report) is not built yet. See `docs/FUTURE-LEADS.md`.
