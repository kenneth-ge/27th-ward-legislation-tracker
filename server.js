import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  DEFAULT_RUBRIC, DEFAULT_SUMMARY_PROMPT,
  getConfig, setConfig, getLastSynced, setLastSynced,
  insertLegislation, listLegislation, getByColumn, setColumn, moveItem,
  markBoardReported, countOnBoard,
  saveReport, getReport,
} from './db.js';
import { fetchFederal } from './sources/federal.js';
import { fetchState } from './sources/state.js';
import { fetchCounty } from './sources/county.js';
import { judgeItem, summarize, aiEnabled } from './ai.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use(express.static(join(__dirname, 'public')));

const SOURCES = [
  { key: 'federal', label: 'Federal', fetch: fetchFederal },
  { key: 'state', label: 'Illinois State', fetch: fetchState },
  { key: 'county', label: 'Cook County', fetch: fetchCounty },
];

function defaultLookbackISO() {
  const d = new Date();
  d.setMonth(d.getMonth() - 2); // default window when nothing has been downloaded yet
  return d.toISOString();
}

// ---- Status ---------------------------------------------------------------
app.get('/api/status', (req, res) => {
  res.json({
    aiEnabled: aiEnabled(),
    sources: SOURCES.map(s => ({
      key: s.key, label: s.label, lastSynced: getLastSynced(s.key),
    })),
  });
});

// ---- 1) Download new legislation since last sync (default: last 2 months) --
app.post('/api/download', async (req, res) => {
  const report = [];
  try {
    for (const s of SOURCES) {
      const last = getLastSynced(s.key);
      const since = last || defaultLookbackISO();
      const runAt = new Date().toISOString();
      let result;
      try {
        result = await s.fetch(since);
      } catch (err) {
        report.push({ source: s.key, error: String(err), since });
        continue;
      }
      const inserted = insertLegislation(result.items);
      setLastSynced(s.key, runAt);
      report.push({
        source: s.key, since, fetched: result.items.length,
        inserted, usingMock: !!result.usingMock,
        note: result.error || null,
      });
    }
    res.json({ ok: true, report });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err), report });
  }
});

// ---- Legislation lists ----------------------------------------------------
app.get('/api/legislation', (req, res) => {
  const all = listLegislation();
  res.json({
    new: all.filter(r => r.column_name === 'new'),
    filtered: all.filter(r => r.column_name === 'filtered'),
  });
});

// ---- 2) Filter: judge all 'new' items with the AI rubric ------------------
app.post('/api/filter', async (req, res) => {
  const rubric = getConfig('rubric', DEFAULT_RUBRIC);
  const items = getByColumn('new');
  const results = [];
  try {
    for (const it of items) {
      const verdict = await judgeItem(it, rubric);
      if (verdict.related) {
        setColumn(it.id, 'filtered', 1, verdict.reason);
      } else {
        setColumn(it.id, 'new', 0, verdict.reason);
      }
      results.push({ id: it.id, related: verdict.related, reason: verdict.reason });
    }
    res.json({ ok: true, judged: results.length, moved: results.filter(r => r.related).length, results });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ---- Manual move between the first two columns ----------------------------
app.post('/api/move', (req, res) => {
  const { id, column } = req.body || {};
  if (!id || !['new', 'filtered'].includes(column))
    return res.status(400).json({ ok: false, error: 'id and column (new|filtered) required' });
  moveItem(id, column);
  res.json({ ok: true });
});

// ---- 3) Summarize filtered legislation into a report ----------------------
app.post('/api/summarize', async (req, res) => {
  const prompt = getConfig('summary_prompt', DEFAULT_SUMMARY_PROMPT);
  const items = getByColumn('filtered');
  // Guard: don't archive an un-triaged board. A report only "closes out" the batch
  // when there is at least one Chicago-related item to report on.
  if (items.length === 0)
    return res.json({ ok: true, count: 0, archived: 0, unchanged: true });
  try {
    const content = await summarize(items, prompt);
    saveReport(content);
    // Closing out: archive everything currently on the board so the next download
    // shows only legislation new since this report.
    const archived = markBoardReported();
    res.json({ ok: true, content, count: items.length, archived, generated_at: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

app.get('/api/report', (req, res) => res.json(getReport() || { content: '', generated_at: null }));

// ---- Rubric + summary prompt editors --------------------------------------
app.get('/api/rubric', (req, res) =>
  res.json({ value: getConfig('rubric', DEFAULT_RUBRIC), default: DEFAULT_RUBRIC }));
app.put('/api/rubric', (req, res) => {
  setConfig('rubric', String(req.body?.value ?? ''));
  res.json({ ok: true });
});

app.get('/api/summary-prompt', (req, res) =>
  res.json({ value: getConfig('summary_prompt', DEFAULT_SUMMARY_PROMPT), default: DEFAULT_SUMMARY_PROMPT }));
app.put('/api/summary-prompt', (req, res) => {
  setConfig('summary_prompt', String(req.body?.value ?? ''));
  res.json({ ok: true });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n  Chicago Legislation Tracker running at  http://localhost:${PORT}`);
  console.log(`  AI mode: ${aiEnabled() ? 'live (Anthropic)' : 'sample/mock (no ANTHROPIC_API_KEY)'}\n`);
});
