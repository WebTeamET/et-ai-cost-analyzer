# Future: lead step

Not built yet. This is where it plugs in when we need it.

## What it does

After the report, the visitor enters their name and work email and ticks consent. We save the lead and email them the PDF.

## Pieces to add

| Piece | Suggested tool | Where |
|---|---|---|
| Lead form | React component | `components/LeadForm.tsx`, shown in `components/Report.tsx` next to "Download PDF report" |
| Save lead | Postgres (Supabase or Neon on Vercel) | `app/api/leads/route.ts` |
| Email the report | Nodemailer + SMTP | Reuse `reportHtml()` and `launchBrowser()` from `lib/pdf/` to make the attachment |
| Shared rate limit | Upstash Redis / Vercel KV | Replace the in-memory limit in `app/api/report-pdf/route.ts` and use it for `/api/leads` too |
| Admin list of leads | Simple protected page | `app/admin/` with login |

## Rules to follow

- Separate consent checkboxes: "contact me" and "store my details", plus a privacy policy link (India DPDP Act, GDPR).
- Store only name, email, company, consent time and the calculated summary. Never the uploaded file.
- Keep secrets (`DATABASE_URL`, `SMTP_*`) in Vercel environment variables, never in code.
- Add a spam check (honeypot field or Cloudflare Turnstile) on the form.

## Leads table (starting point)

```sql
create table leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  consent_contact boolean not null,
  consent_store boolean not null,
  biz_type text,
  monthly_spend_usd numeric,
  saving_usd numeric,
  created_at timestamptz not null default now()
);
```
