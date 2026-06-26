// SQLite storage using Node's built-in node:sqlite (no native build, no install).
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const db = new DatabaseSync(join(__dirname, 'data.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS legislation (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    source        TEXT NOT NULL,            -- 'federal' | 'state' | 'county'
    source_id     TEXT NOT NULL,            -- stable id within that source
    identifier    TEXT,                     -- e.g. "HR 1234", "SB 56", "25-1234"
    title         TEXT,
    summary       TEXT,
    url           TEXT,
    introduced_on TEXT,                     -- ISO date
    last_action   TEXT,
    raw           TEXT,                     -- original JSON for reference
    column_name   TEXT NOT NULL DEFAULT 'new',  -- 'new' | 'filtered'
    ai_related    INTEGER,                  -- 1 / 0 / NULL (not yet judged)
    ai_reason     TEXT,
    downloaded_at TEXT NOT NULL,
    UNIQUE(source, source_id)
  );

  CREATE TABLE IF NOT EXISTS sync_state (
    source         TEXT PRIMARY KEY,
    last_synced_at TEXT
  );

  CREATE TABLE IF NOT EXISTS config (
    key   TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS report (
    id           INTEGER PRIMARY KEY CHECK (id = 1),
    content      TEXT,
    generated_at TEXT
  );
`);

// Lightweight migration: stamp recording when an item was last included in a report,
// so each new report can cover only the diff since the previous one.
{
  const cols = db.prepare('PRAGMA table_info(legislation)').all().map(c => c.name);
  if (!cols.includes('reported_at'))
    db.exec('ALTER TABLE legislation ADD COLUMN reported_at TEXT');
}

// ---- Config (rubric + summary prompt) -------------------------------------
const DEFAULT_RUBRIC = `You are judging whether a piece of legislation is relevant to the CITY OF CHICAGO specifically.

Mark it RELATED if any of the following are true:
- It names Chicago, or a Chicago agency (CTA, CPS, CPD, Chicago Park District, etc.).
- It affects municipalities the size of Chicago, or "home rule" units, in a way Chicago would feel.
- It changes funding, mandates, or authority for large Illinois cities, transit, housing, policing, or schools in a way that materially impacts Chicago.
- It targets Cook County government in a way that directly affects Chicago residents.

Mark it NOT RELATED if it is:
- Purely about another city, county, or rural area.
- A ceremonial / commemorative measure with no policy effect on Chicago.
- Narrow to a state agency or program with no Chicago nexus.

Be strict: when in doubt and there is no clear Chicago connection, mark NOT RELATED.`;

const DEFAULT_SUMMARY_PROMPT = `You are a policy aide for a Chicago alderman's office. Write a concise briefing report on the legislation provided.

Structure:
1. A short executive summary (2-4 sentences) of the overall landscape.
2. Group items by level: Federal, Illinois State, Cook County.
3. For each item, give one to two sentences: what it does and why it matters to Chicago.
4. End with a "Watch list" of the 3 most important items to act on, with a one-line reason each.

Use clear Markdown. Be specific and avoid filler.`;

function getConfig(key, fallback) {
  const row = db.prepare('SELECT value FROM config WHERE key = ?').get(key);
  return row ? row.value : fallback;
}
function setConfig(key, value) {
  db.prepare(`INSERT INTO config (key, value) VALUES (?, ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, value);
}

// Seed defaults once (only if not already present).
if (db.prepare('SELECT value FROM config WHERE key = ?').get('rubric') === undefined)
  setConfig('rubric', DEFAULT_RUBRIC);
if (db.prepare('SELECT value FROM config WHERE key = ?').get('summary_prompt') === undefined)
  setConfig('summary_prompt', DEFAULT_SUMMARY_PROMPT);

// ---- Sync state -----------------------------------------------------------
function getLastSynced(source) {
  const row = db.prepare('SELECT last_synced_at FROM sync_state WHERE source = ?').get(source);
  return row ? row.last_synced_at : null;
}
function setLastSynced(source, iso) {
  db.prepare(`INSERT INTO sync_state (source, last_synced_at) VALUES (?, ?)
              ON CONFLICT(source) DO UPDATE SET last_synced_at = excluded.last_synced_at`)
    .run(source, iso);
}

// ---- Legislation ----------------------------------------------------------
// Returns number of newly inserted rows (existing source_ids are ignored).
function insertLegislation(items) {
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO legislation
      (source, source_id, identifier, title, summary, url, introduced_on, last_action, raw, downloaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  let inserted = 0;
  const now = new Date().toISOString();
  for (const it of items) {
    const res = stmt.run(
      it.source, String(it.source_id), it.identifier ?? null, it.title ?? null,
      it.summary ?? null, it.url ?? null, it.introduced_on ?? null,
      it.last_action ?? null, JSON.stringify(it.raw ?? it), now);
    inserted += res.changes;
  }
  return inserted;
}

// Only items that have NOT yet been included in a report appear on the board.
function listLegislation() {
  return db.prepare(`SELECT id, source, source_id, identifier, title, summary, url,
                            introduced_on, last_action, column_name, ai_related, ai_reason
                     FROM legislation
                     WHERE reported_at IS NULL
                     ORDER BY (introduced_on IS NULL), introduced_on DESC, id DESC`).all();
}

function getByColumn(column) {
  return db.prepare(`SELECT * FROM legislation WHERE column_name = ? AND reported_at IS NULL
                     ORDER BY (introduced_on IS NULL), introduced_on DESC, id DESC`).all(column);
}

// Archive every item currently on the board (both columns) off it, by stamping
// reported_at. Returns the number archived. Called when a report is generated so
// the next download only surfaces legislation new since this report.
function markBoardReported() {
  const now = new Date().toISOString();
  const res = db.prepare(`UPDATE legislation SET reported_at = ? WHERE reported_at IS NULL`).run(now);
  return res.changes;
}

// Count of items waiting on the board (used to decide whether a report is meaningful).
function countOnBoard() {
  return db.prepare(`SELECT COUNT(*) AS n FROM legislation WHERE reported_at IS NULL`).get().n;
}

function setColumn(id, column, related = null, reason = null) {
  db.prepare(`UPDATE legislation SET column_name = ?, ai_related = ?, ai_reason = ? WHERE id = ?`)
    .run(column, related, reason, id);
}

function moveItem(id, column) {
  db.prepare(`UPDATE legislation SET column_name = ? WHERE id = ?`).run(column, id);
}

// ---- Report ---------------------------------------------------------------
function saveReport(content) {
  db.prepare(`INSERT INTO report (id, content, generated_at) VALUES (1, ?, ?)
              ON CONFLICT(id) DO UPDATE SET content = excluded.content, generated_at = excluded.generated_at`)
    .run(content, new Date().toISOString());
}
function getReport() {
  return db.prepare('SELECT content, generated_at FROM report WHERE id = 1').get() || null;
}

export {
  db, DEFAULT_RUBRIC, DEFAULT_SUMMARY_PROMPT,
  getConfig, setConfig, getLastSynced, setLastSynced,
  insertLegislation, listLegislation, getByColumn, setColumn, moveItem,
  markBoardReported, countOnBoard,
  saveReport, getReport,
};
