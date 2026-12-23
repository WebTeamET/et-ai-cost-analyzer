/* POST /api/report-pdf: turns the calculated report into a branded PDF.
   It receives only the calculated results (totals and findings), never the visitor's raw file. */
import { launchBrowser } from '@/lib/pdf/browser';
import { reportHtml } from '@/lib/pdf/report-html';
import { parsePdfRequest } from '@/lib/pdf/validate';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_BODY = 200_000; // bytes; a real report is about 10 KB
const LIMIT = 10; // PDFs per IP per 10 minutes
const WINDOW_MS = 10 * 60_000;

// Per-IP rate limit. In memory, so each server instance counts on its own:
// enough to stop casual abuse; move to Upstash/Vercel KV when leads are added.
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  if (limited(ip)) return Response.json({ error: 'Too many PDFs. Please wait a few minutes.' }, { status: 429 });

  const text = await req.text();
  if (text.length > MAX_BODY) return Response.json({ error: 'Report too large.' }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 });
  }
  const input = parsePdfRequest(body);
  if (!input) {
    console.error('PDF report rejected: the request did not pass validation');
    return Response.json({ error: 'Invalid report.' }, { status: 400 });
  }

  let browser: Awaited<ReturnType<typeof launchBrowser>> | undefined;
  try {
    const html = await reportHtml(input.report, input.view, input.bizLabel, input.bizType);
    browser = await launchBrowser();
    // No scripts and no network: the page only shows the HTML we built
    const context = await browser.newContext({ javaScriptEnabled: false });
    await context.route('**/*', (route) => route.abort());
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '16mm', bottom: '16mm', left: '14mm', right: '14mm' },
    });
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="ai-cost-report.pdf"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    // The technical reason goes to the server log only
    console.error('PDF report failed', e);
    return Response.json({ error: 'Something went wrong on our side. Please try again in a few minutes.' }, { status: 500 });
  } finally {
    await browser?.close();
  }
}
