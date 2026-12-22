'use client';

/* "Don't know how to get this file?": asks how the visitor uses AI first,
   then shows only the steps for their situation (most have no developer) */
import { useState, type ReactNode } from 'react';
import { CONTACT_URL } from '@/lib/format';

// Message a visitor can forward as-is to whoever set up their AI
const DEV_MESSAGE = `Hi, could you export our AI usage log for the last 30 days as a CSV or JSON file?

Please include one line per AI request, with these columns:
- timestamp
- model
- input_tokens
- output_tokens

And if possible:
- latency_ms (how long the answer took)
- status (success or error)
- prompt_hash (a hash of the question, not the question text)
- feature (which part of our app made the request)
- session_id (which chat the request belongs to)
- feedback (thumbs up/down or a 1-5 rating, if we collect it)
- clicked / booked / purchased (did the customer act on the answer)

Please don't include customer names, emails or message text.`;

const EXAMPLES = [
  { href: '/samples/1-full-request-log.csv', name: 'Full log (CSV)', desc: 'Every column. Unlocks all 8 checks.' },
  { href: '/samples/2-basic-request-log.csv', name: 'Basic log (CSV)', desc: 'Only time, model and tokens. 3 of 8 checks run.' },
  { href: '/samples/3-daily-totals.csv', name: 'Daily totals (CSV)', desc: 'Like an OpenAI or Anthropic dashboard export.' },
  { href: '/samples/4-full-request-log.json', name: 'Full log (JSON)', desc: 'Same as the full log, in JSON.' },
];

type Path = 'built' | 'direct' | 'app' | 'unsure' | 'example';
type Choice = Exclude<Path, 'example'>;

// Line icons (24px grid, same stroke style as the upload icon)
const ICONS: Record<Choice, ReactNode> = {
  // wrench: someone built it
  built: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3.5 17.5a2.1 2.1 0 0 0 3 3l5.8-5.8a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.6-.4-.4-2.6z" />,
  // card: we pay the AI company
  direct: <><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6.5 15h4" /></>,
  // chat bubble: chatbot app
  app: <path d="M20.5 12a8.5 8.5 0 0 1-12.3 7.6L3.5 20.5l1-4.4A8.5 8.5 0 1 1 20.5 12z" />,
  // question mark: not sure
  unsure: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9M12 17.2h.01" /></>,
};

const CHOICES: { id: Choice; title: string; hint: string }[] = [
  { id: 'built', title: 'Someone built it', hint: 'A developer, agency or freelancer set it up' },
  { id: 'direct', title: 'We pay OpenAI or Claude', hint: 'We get a monthly bill from the AI company' },
  { id: 'app', title: 'We use a chatbot app', hint: 'Tidio, Intercom or a WordPress plugin' },
  { id: 'unsure', title: 'Not sure', hint: 'No problem, we’ll work it out with you' },
];

const Icon = ({ id }: { id: Choice }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[id]}</svg>
);

export default function FileGuide() {
  const [path, setPath] = useState<Path | null>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(DEV_MESSAGE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  const bookCall = <a href={CONTACT_URL} className="btn btn-gold btn-sm">Book a free call</a>;
  const picked = CHOICES.find((c) => c.id === path);

  return (
    <details className="guide">
      <summary><span className="guide-q">Don&apos;t know how to get this file?</span> <span>We&apos;ll show you →</span></summary>
      <div className="guide-body">
        {path === null ? (
          <>
            <div className="guide-head">
              <h3 className="guide-ask" id="guide-ask">How do you use AI on your website?</h3>
              <p className="guide-why">Your AI usage is private and sits inside your AI account, so we can&apos;t scan it from outside. Pick one and we&apos;ll show you the easiest way to get your file.</p>
            </div>
            <div className="guide-choices" role="group" aria-labelledby="guide-ask">
              {CHOICES.map((c) => (
                <button key={c.id} type="button" className="guide-choice" onClick={() => setPath(c.id)}>
                  <span className="guide-icon"><Icon id={c.id} /></span>
                  <b>{c.title}</b>
                  <small>{c.hint}</small>
                  <span className="guide-arrow" aria-hidden="true">→</span>
                </button>
              ))}
            </div>
            <p className="guide-foot">
              Just want to see how it works?{' '}
              <button type="button" className="guide-inline" onClick={() => setPath('example')}>Try an example file →</button>
            </p>
          </>
        ) : (
          <div className="guide-picked">
            <span className="guide-picked-label">
              {picked && <span className="guide-icon guide-icon-sm"><Icon id={picked.id} /></span>}
              <span>Your answer: <b>{picked ? picked.title : 'Try an example file'}</b></span>
            </span>
            <button type="button" className="guide-inline" onClick={() => setPath(null)}>Change</button>
          </div>
        )}

        {path === 'built' && (
          <div className="guide-panel">
            <h4>Ask whoever set up your AI</h4>
            <p>Copy this message and send it to the developer, agency or freelancer who built your website or chatbot. It tells them exactly what to export.</p>
            <pre className="guide-msg">{DEV_MESSAGE}</pre>
            <button type="button" className="btn btn-gold btn-sm" onClick={copy}>{copied ? '✓ Copied' : 'Copy message'}</button>
            <p className="guide-note">Can&apos;t reach them, or not sure who set it up? Book a free call and we&apos;ll help.</p>
          </div>
        )}

        {path === 'direct' && (
          <div className="guide-panel">
            <h4>Download it yourself, no developer needed</h4>
            <ol className="guide-list">
              <li><span>Log in to your <b>OpenAI dashboard</b> or <b>Anthropic Console</b> (the account your AI bill comes from).</span></li>
              <li><span>Open the <b>Usage</b> or <b>Cost</b> page.</span></li>
              <li><span>Pick the <b>last 30 days</b> and click <b>Export</b>.</span></li>
              <li><span>Upload that file above.</span></li>
            </ol>
            <p className="guide-note">
              <span className="tag">Daily totals only</span><br />
              This file shows what you spend, your trend and whether messages are too long. For all 8 checks (repeated questions, failures, speed), you need one line per request. If you use <b>Langfuse</b> or <b>Helicone</b>, export your requests list from there instead: it has everything.
            </p>
          </div>
        )}

        {path === 'app' && (
          <div className="guide-panel">
            <h4>First, check how your chatbot pays for AI</h4>
            <p>Chatbot apps don&apos;t export AI usage themselves, but some use your own OpenAI or Claude account behind the scenes. If yours does, you can get the file. Here is how to check:</p>
            <ol className="guide-list">
              <li><span>Log in to your chatbot app, or your <b>WordPress admin</b> if it&apos;s a plugin.</span></li>
              <li><span>Open its <b>Settings</b> and look for <b>AI</b>, <b>Integrations</b> or <b>API</b>.</span></li>
              <li><span>Look for a box called <b>OpenAI API key</b> or <b>Claude API key</b> with a key filled in.</span></li>
            </ol>
            <div className="guide-result">
              <p><b>Found a key?</b> Your AI usage is in your OpenAI or Claude account.{' '}
                <button type="button" className="guide-inline" onClick={() => setPath('direct')}>See how to download your file</button>.</p>
              <p><b>No key, or not sure?</b> Your chatbot app includes the AI in its monthly plan. Book a free call: we&apos;ll check whether your plan suits how much you use it, and whether a cheaper setup would work better.</p>
            </div>
            {bookCall}
          </div>
        )}

        {path === 'unsure' && (
          <div className="guide-panel">
            <h4>No problem, let us do it</h4>
            <p>Book a free call. We&apos;ll find out how your AI is set up, help you export the file and walk you through your report.</p>
            {bookCall}
          </div>
        )}

        {path === 'example' && (
          <div className="guide-panel">
            <h4>Try an example file</h4>
            <p>Download an example file (made-up data), then upload it above.</p>
            <div className="guide-files">
              {EXAMPLES.map((f) => (
                <a key={f.href} href={f.href} download>
                  <span><b>{f.name}</b><br /><small>{f.desc}</small></span>
                  <span>Download ↓</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
