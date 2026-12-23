'use client';

/* Upload → report. Columns are asked for only when a needed one can't be found.
   The file is read and analysed in the browser. */
import { useEffect, useRef, useState } from 'react';
import { analyse, BUSINESS, type BizType, type Report as ReportData } from '@/lib/analyse';
import { autoMap, cleanRows, FIELDS, MAX_FILE_MB, MAX_ROWS, missingFields, parseFile, VisitorError, whyNoReport, type FieldKey, type Mapping, type RawRow } from '@/lib/parse';
import { makeSampleData } from '@/lib/sample-data';
import Estimate from './Estimate';
import EstimateReport, { type EstimateData } from './EstimateReport';
import FileGuide from './FileGuide';
import Report from './Report';
import ReportIntro from './ReportIntro';

export default function Tool() {
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState('');
  const [biz, setBiz] = useState<BizType>('general');
  const [error, setError] = useState('');
  const [raw, setRaw] = useState<{ rows: RawRow[]; cut: boolean } | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [askColumns, setAskColumns] = useState(false);
  const [report, setReport] = useState<ReportData | null>(null);
  const [estimated, setEstimated] = useState<EstimateData | null>(null);
  const [isSample, setIsSample] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function pickFile(f?: File) {
    setError('');
    if (!f) return;
    if (!/\.(csv|json|jsonl)$/i.test(f.name)) return setError('Please choose a .csv or .json file.');
    if (f.size > MAX_FILE_MB * 1024 * 1024) return setError(`This file is over ${MAX_FILE_MB} MB. Please export a shorter period, for example the last 30 days.`);
    setFile(f);
    setLabel(f.name);
    setIsSample(false);
  }

  async function readFile() {
    if (!file) return inputRef.current?.click();
    try {
      const rows = parseFile(file.name, await file.text());
      load(rows.slice(0, MAX_ROWS), rows.length > MAX_ROWS, biz);
    } catch (e) {
      console.error('Could not read the file', e);
      setError(`We could not read this file. ${e instanceof VisitorError ? e.message : 'Please check it is a CSV or JSON export, then try again.'}`);
    }
  }

  function load(rows: RawRow[], cut: boolean, bizType: BizType) {
    const hs = [...new Set(rows.slice(0, 50).flatMap(Object.keys))];
    const map = autoMap(hs, rows.slice(0, 50));
    setRaw({ rows, cut });
    setHeaders(hs);
    setMapping(map);
    if (missingFields(map).length) setAskColumns(true);
    else run(rows, cut, map, bizType);
  }

  function run(rows: RawRow[], cut: boolean, map: Mapping, bizType: BizType) {
    setError('');
    const missing = missingFields(map);
    if (missing.length) return setError(`Please pick a column for: ${missing.map((f) => FIELDS[f].label).join(', ')}.`);
    // Anything unexpected here is technical: log it and show a plain message
    try {
      const cleaned = cleanRows(rows, map);
      const problem = whyNoReport(cleaned, map);
      if (problem) {
        setAskColumns(true);
        return setError(problem);
      }
      const { rows: clean, notes, warnings } = cleaned;
      if (cut) warnings.push(`Your file was large, so only the first ${MAX_ROWS.toLocaleString('en-US')} rows were checked.`);
      setAskColumns(false);
      setReport(analyse(clean, bizType, notes, warnings, cleaned.unpriced > 0));
    } catch (e) {
      console.error('Could not build the report', e);
      setError('Something went wrong on our side. Please try again in a few minutes.');
    }
  }

  function trySample() {
    setBiz('hotel');
    setFile(null);
    setLabel('Sample: hotel booking assistant');
    setIsSample(true);
    load(makeSampleData(), false, 'hotel');
  }

  function changeBiz(b: BizType) {
    setBiz(b);
    if (raw && report) run(raw.rows, raw.cut, mapping, b);
  }

  // A new report opens at the top of the page, like a new page
  useEffect(() => {
    if (report) window.scrollTo({ top: 0 });
  }, [report]);

  // /#sample (footer link, "See a sample report") opens the sample report
  useEffect(() => {
    const open = () => { if (window.location.hash === '#sample') trySample(); };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);

  function backToChecker() {
    setReport(null);
    setRaw(null);
    setFile(null);
    setLabel('');
    setIsSample(false);
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    window.scrollTo({ top: 0 });
  }

  const bizSelect = (
    <span className="biz-pick">
      <label htmlFor="bizType">My AI assistant is for</label>
      <select id="bizType" value={biz} onChange={(e) => changeBiz(e.target.value as BizType)}>
        {(Object.keys(BUSINESS) as BizType[]).map((k) => <option key={k} value={k}>{BUSINESS[k].label}</option>)}
      </select>
    </span>
  );

  /* ---------- Report view ---------- */
  if (report)
    return (
      <>
        <ReportIntro
          report={report}
          title={isSample ? 'Your sample report is ready' : 'Your report is ready'}
          subtitle={isSample
            ? 'A made-up hotel booking assistant. The data is invented, but the checks and the layout are real.'
            : `Based on ${label}. Your file stayed in your browser and was not uploaded.`}
          isSample={isSample}
          bizSelect={bizSelect}
          onBack={backToChecker}
        />
        <div className="results">
          <Report report={report} biz={biz} />
        </div>
      </>
    );

  if (estimated) return <EstimateReport data={estimated} onBack={() => setEstimated(null)} />;

  /* ---------- Home view ---------- */
  return (
    <>
      <section className="hero" id="tool" aria-labelledby="hero-title">
        <div className="hero-rings" aria-hidden="true" />
        <div className="hero-inner">
          <h1 className="h1" id="hero-title">
            Is your AI app <span className="gold-deep">wasting money</span>?
          </h1>
          <p className="sub">Upload your AI usage file. No file? Get a rough estimate below. With a file, see what you spend, where money is wasted and how to cut the cost, in one easy-to-read report with clear steps to fix what matters.</p>

          <form
            className={`upload-bar${dragOver ? ' is-over' : ''}`}
            onSubmit={(e) => { e.preventDefault(); readFile(); }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); pickFile(e.dataTransfer.files[0]); }}
          >
            <label className={`file-pick${label ? ' has-file' : ''}`}>
              <input ref={inputRef} type="file" accept=".csv,.json,.jsonl,application/json,text/csv" onChange={(e) => pickFile(e.target.files?.[0])} />
              <span className="file-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></svg>
              </span>
              <span id="fileName">{label || 'Choose your usage file (CSV or JSON)'}</span>
            </label>
            <button type="submit" className="btn btn-gold">Check my AI costs <span aria-hidden="true">→</span></button>
          </form>

          <div className="options">{bizSelect}</div>

          {error && <div className="error-msg" role="alert">{error}</div>}


          {askColumns && raw && (
            <div className="mapping">
              <p><b>Match your columns.</b> We filled in what we could. Pick the right column from your file for anything that is empty or wrong. Only the first 3 are needed.</p>
              {missingFields(mapping).length > 0 && <p>We could not recognise a column for: <b>{missingFields(mapping).map((f) => FIELDS[f].label).join(', ')}</b>.</p>}
              <div className="map-grid">
                {(Object.keys(FIELDS) as FieldKey[]).map((k) => (
                  <label className="map-row" key={k}>
                    <span>{FIELDS[k].label}{FIELDS[k].required ? ' (needed)' : ''}</span>
                    <select value={mapping[k] ?? ''} onChange={(e) => setMapping({ ...mapping, [k]: e.target.value || undefined })}>
                      <option value="">— not in my file —</option>
                      {headers.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <button type="button" className="btn btn-gold btn-sm" onClick={() => run(raw.rows, raw.cut, mapping, biz)}>Check my AI costs</button>
            </div>
          )}

          <div id="get-file"><FileGuide /></div>
          <Estimate onShow={(data) => { setEstimated(data); window.scrollTo({ top: 0 }); }} />

          <p className="small-caps">Your file is checked on your own device · It is never uploaded</p>
          <div className="hero-links">
            <button type="button" onClick={trySample}>See a sample report <span aria-hidden="true">→</span></button>
            <a href="#how">How it works</a>
          </div>
        </div>
      </section>

      <section className="features" id="how" aria-label="How it works">
        <div className="feature-card">
          <span className="feature-num">01</span>
          <span className="feature-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
          </span>
          <h2>Works with any AI provider</h2>
          <p>OpenAI, Anthropic, Google Gemini and logging tools like Langfuse or Helicone. CSV or JSON. No login, no install.</p>
        </div>
        <div className="feature-card">
          <span className="feature-num">02</span>
          <span className="feature-icon" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          </span>
          <h2>Download as PDF</h2>
          <p>Share a clear report with your team or your developer, with the money saved and a fix for every problem.</p>
        </div>
      </section>

    </>
  );
}
