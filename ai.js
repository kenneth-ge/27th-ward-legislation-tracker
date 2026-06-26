// AI layer: rubric-based filtering and report summarization via Anthropic Claude.
// When ANTHROPIC_API_KEY is absent, a transparent mock keeps the full flow working.
import Anthropic from '@anthropic-ai/sdk';

const FILTER_MODEL = process.env.FILTER_MODEL || 'claude-sonnet-4-6';
const SUMMARY_MODEL = process.env.SUMMARY_MODEL || 'claude-opus-4-8';

function client() {
  if (process.env.MOCK_ALL === '1') return null;
  const key = process.env.ANTHROPIC_API_KEY;
  return key ? new Anthropic({ apiKey: key }) : null;
}

export function aiEnabled() {
  return process.env.MOCK_ALL !== '1' && !!process.env.ANTHROPIC_API_KEY;
}

// ---- Filtering ------------------------------------------------------------
// Judge a single item against the rubric -> { related: bool, reason: string }.
export async function judgeItem(item, rubric) {
  const c = client();
  const itemText =
    `Level: ${item.source}\nIdentifier: ${item.identifier}\nTitle: ${item.title}\n` +
    `Summary: ${item.summary}\nLatest action: ${item.last_action || ''}`;

  if (!c) return mockJudge(item, rubric);

  const res = await c.messages.create({
    model: FILTER_MODEL,
    max_tokens: 300,
    system: rubric +
      '\n\nReturn ONLY a JSON object: {"related": true|false, "reason": "<one sentence>"}.',
    messages: [{ role: 'user', content: `Legislation:\n${itemText}` }],
  });
  const text = res.content.map(b => (b.type === 'text' ? b.text : '')).join('');
  return parseJudge(text, item, rubric);
}

function parseJudge(text, item, rubric) {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    const obj = JSON.parse(match ? match[0] : text);
    return { related: !!obj.related, reason: String(obj.reason || '').slice(0, 400) };
  } catch {
    return mockJudge(item, rubric); // never break the flow on a parse miss
  }
}

// Heuristic stand-in for the model: keyword match on Chicago relevance.
function mockJudge(item) {
  const hay = `${item.title} ${item.summary} ${item.last_action || ''}`.toLowerCase();
  const yes = ['chicago', 'cps', 'cta', 'home rule', 'home-rule', 'cook county health',
    'casino', 'great lakes', 'south side', 'north side', 'municipal police',
    'community policing', 'lead service line'];
  const no = ['rural', 'downstate', 'dairy', 'wrestling', 'suburban', 'agricultural',
    'forest preserve', 'volunteer of the year', 'township'];
  const hasYes = yes.some(k => hay.includes(k));
  const hasNo = no.some(k => hay.includes(k));
  const related = hasYes && !(hasNo && !hay.includes('chicago'));
  return {
    related,
    reason: related
      ? '[sample judgment] Mentions a Chicago-relevant program, agency, or large-city policy.'
      : '[sample judgment] No clear connection to the City of Chicago.',
  };
}

// ---- Summarization --------------------------------------------------------
export async function summarize(items, prompt) {
  const c = client();
  const corpus = items.map((it, i) =>
    `${i + 1}. [${labelLevel(it.source)}] ${it.identifier} — ${it.title}\n   ${it.summary}\n   Latest action: ${it.last_action || 'n/a'}\n   Link: ${it.url || 'n/a'}`
  ).join('\n');

  if (!c) return mockSummary(items);

  const res = await c.messages.create({
    model: SUMMARY_MODEL,
    max_tokens: 2000,
    system: prompt,
    messages: [{ role: 'user', content: `Legislation to summarize (${items.length} items):\n\n${corpus}` }],
  });
  return res.content.map(b => (b.type === 'text' ? b.text : '')).join('');
}

function labelLevel(s) {
  return s === 'federal' ? 'Federal' : s === 'state' ? 'Illinois State' : 'Cook County';
}

function mockSummary(items) {
  if (items.length === 0) return '_No filtered legislation to summarize yet._';
  const groups = { federal: [], state: [], county: [] };
  for (const it of items) (groups[it.source] || (groups[it.source] = [])).push(it);
  const section = (name, arr) => arr.length
    ? `\n## ${name}\n` + arr.map(it =>
        `- **${it.identifier} — ${it.title}.** ${it.summary} _(Latest: ${it.last_action || 'n/a'})_`).join('\n')
    : '';
  const watch = items.slice(0, 3).map(it =>
    `- **${it.identifier}** — ${it.title}. Track for direct impact on Chicago.`).join('\n');

  return `_(Sample report — add an ANTHROPIC_API_KEY in your .env to generate a real AI briefing.)_

# Chicago Legislation Briefing

**Executive summary.** ${items.length} item(s) passed the Chicago-relevance filter across federal, state, and county levels. The most consequential touch transit funding, home-rule taxing authority, school governance, and county health and property-tax programs — all with direct effects on Chicago residents.
${section('Federal', groups.federal)}${section('Illinois State', groups.state)}${section('Cook County', groups.county)}

## Watch list
${watch}`;
}
