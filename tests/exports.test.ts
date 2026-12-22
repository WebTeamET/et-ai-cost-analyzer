/* Files shaped like real exports from AI logging tools. Confirm with a real export before relying on a new tool. */
import { describe, expect, it } from 'vitest';
import { analyse } from '@/lib/analyse';
import { autoMap, cleanRows, maskKey, parseCSV, parseJSON } from '@/lib/parse';

const load = (raw: ReturnType<typeof parseCSV>) => {
  const map = autoMap([...new Set(raw.flatMap(Object.keys))], raw.slice(0, 50));
  return { map, ...cleanRows(raw, map) };
};

describe('Langfuse', () => {
  const header = 'id,traceId,type,name,startTime,endTime,model,input,output,level,promptTokens,completionTokens,totalTokens,calculatedTotalCost,latency,sessionId';
  const lines = Array.from({ length: 60 }, (_, i) => {
    const gen = i % 3 !== 2; // every third row is a SPAN (no tokens)
    return gen
      ? `o${i},t${i},GENERATION,room-search,2026-11-0${1 + (i % 7)}T10:${String(i % 60).padStart(2, '0')}:00Z,,gpt-4o,"What rooms are free, 12 Dec?","Two rooms: Deluxe, Suite",${i % 10 === 0 ? 'ERROR' : 'DEFAULT'},${900 + i},${150 + i},${1050 + 2 * i},0.004,${(1.5 + (i % 5) * 0.4).toFixed(1)},sess-${Math.floor(i / 4)}`
      : `o${i},t${i},SPAN,retriever,2026-11-01T10:00:00Z,,,,,DEFAULT,,,,,0.2,sess-${Math.floor(i / 4)}`;
  });
  const { map, rows, notes } = load(parseCSV([header, ...lines].join('\n')));

  it('reads token counts, not the question text', () => {
    expect(map).toMatchObject({ inTok: 'promptTokens', outTok: 'completionTokens', cost: 'calculatedTotalCost', latency: 'latency', status: 'level', session: 'sessionId', key: 'input', step: 'type', model: 'model' });
  });
  it('keeps AI calls only and says so', () => {
    expect(rows).toHaveLength(40);
    expect(notes.some((n) => /20 other steps/.test(n))).toBe(true);
  });
  it('converts latency in seconds and spots ERROR rows', () => {
    expect(rows[0].latency).toBeGreaterThan(1000);
    expect(rows.some((r) => r.failed)).toBe(true);
  });

  it('reads the nested JSON export (usage.input, chat messages as input)', () => {
    const json = JSON.stringify({ data: Array.from({ length: 30 }, (_, i) => ({ type: 'GENERATION', model: 'claude-sonnet', startTime: '2026-11-02T09:00:00Z', input: [{ role: 'user', content: i % 2 ? 'Is breakfast included?' : 'Do you have parking?' }], usage: { input: 400, output: 90, total: 490 } })) });
    const { map: m, rows: r } = load(parseJSON(json));
    expect(m).toMatchObject({ inTok: 'usage_input', outTok: 'usage_output', key: 'input' });
    expect(new Set(r.map((x) => x.key)).size).toBe(2); // chat messages compared as text, not "[object Object]"
  });
});

describe('LangSmith', () => {
  const header = 'id,name,run_type,start_time,end_time,status,error,inputs,outputs,prompt_tokens,completion_tokens,total_tokens,total_cost,session_id,ls_model_name';
  const lines = Array.from({ length: 50 }, (_, i) => {
    const llm = i % 5 !== 0;
    const start = new Date(Date.UTC(2026, 10, 1 + (i % 7), 12, i));
    const end = new Date(start.getTime() + 2400 + i * 10);
    return llm
      ? `r${i},ChatOpenAI,llm,${start.toISOString()},${end.toISOString()},${i % 9 === 0 ? 'error' : 'success'},,"{}","{}",${700 + i},${120 + i},${820 + 2 * i},0.003,proj-1,gpt-4o-mini`
      : `r${i},AgentExecutor,chain,${start.toISOString()},${end.toISOString()},success,,"{}","{}",,,,,proj-1,`;
  });
  const { map, rows, notes } = load(parseCSV([header, ...lines].join('\n')));

  it('maps the columns and keeps llm runs only', () => {
    expect(map).toMatchObject({ model: 'ls_model_name', time: 'start_time', end: 'end_time', inTok: 'prompt_tokens', outTok: 'completion_tokens', cost: 'total_cost', status: 'status', step: 'run_type' });
    expect(rows).toHaveLength(40);
    expect(notes.some((n) => /other steps/.test(n))).toBe(true);
  });
  it('works out response time from start and end', () => {
    expect(rows[0].latency).toBeGreaterThanOrEqual(2400);
  });
  it('ignores a project-wide session_id so it does not fake "asked again"', () => {
    expect(rows.every((r) => r.session === '')).toBe(true);
    const q = analyse(rows, 'general').cats.find((c) => c.id === 'quality')!;
    expect(q.status).toBe('skip');
  });
});

describe('dashboard exports', () => {
  const header = 'start_time,model,project_name,api_key_id,input_tokens,output_tokens,num_model_requests';
  const rows = Array.from({ length: 28 }, (_, d) => [
    `2026-11-${String(d + 1).padStart(2, '0')},gpt-4o,Website chatbot,sk-proj-aaaaaaaaaaaaaaaaaaaa1111,${8_000_000 + d * 200_000},400000,3000`,
    `2026-11-${String(d + 1).padStart(2, '0')},gpt-4o-mini,Email assistant,sk-proj-bbbbbbbbbbbbbbbbbbbb2222,2000000,150000,1200`,
  ]).flat();
  const { rows: clean } = load(parseCSV([header, ...rows].join('\n')));
  const r = analyse(clean, 'general');

  it('counts calendar days, so 1–28 Nov is 28 days, not 27', () => {
    expect(r.days).toBe(28);
  });
  it('splits spend by project, not just model', () => {
    expect(r.byPartLabel).toBe('project or API key');
    expect(r.byPart.map((p) => p.name).sort()).toEqual(['Email assistant', 'Website chatbot']);
  });
  it('never keeps a full API key', () => {
    expect(maskKey('sk-proj-aaaaaaaaaaaaaaaaaaaa1111')).toBe('sk-…1111');
    expect(maskKey('Website chatbot')).toBe('Website chatbot');
  });
  it('shows spend over time and the expensive-model share', () => {
    expect(r.trend).not.toBeNull();
    expect(r.trend!.change).toBeGreaterThan(0.1); // spend grows day by day in this file
    const model = r.cats.find((c) => c.id === 'model')!;
    expect(model.status).toBe('warn');
    expect(model.findings[0].what).toMatch(/of your AI spend goes to expensive models, mostly GPT-4o/);
    expect(model.findings[0].high).toBeUndefined(); // no money claimed from totals
  });
});
