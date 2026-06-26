// Illinois state legislation via the LegiScan API.
// Docs: https://legiscan.com/legiscan  — free tier 30,000 queries/month.
// Falls back to sample data when LEGISCAN_API_KEY is not set.
import { mockState } from './mock.js';

const BASE = 'https://api.legiscan.com/';

export async function fetchState(sinceISO) {
  const key = process.env.LEGISCAN_API_KEY;
  if (!key || process.env.MOCK_ALL === '1') return { usingMock: true, items: mockState(sinceISO) };

  // 1) Get the current Illinois session list, pick the active session.
  const sessions = await call(key, { op: 'getSessionList', state: 'IL' });
  const session = (sessions.sessions ?? []).sort((a, b) => b.year_end - a.year_end)[0];
  if (!session) return { usingMock: false, items: [] };

  // 2) Master list (lightweight) for that session, then keep changed-since items.
  const master = await call(key, { op: 'getMasterListRaw', id: session.session_id });
  const list = Object.values(master.masterlist ?? {}).filter(v => v && v.bill_id);
  const since = new Date(sinceISO);

  const items = [];
  for (const b of list) {
    const changed = b.last_action_date ? new Date(b.last_action_date) : null;
    if (changed && changed < since) continue;
    items.push({
      source: 'state',
      source_id: String(b.bill_id),
      identifier: b.number,
      title: b.title ?? '',
      summary: b.description ?? '',
      url: b.url ?? null,
      introduced_on: b.last_action_date ?? null,
      last_action: b.last_action ?? null,
      raw: b,
    });
  }
  return { usingMock: false, items };
}

async function call(key, params) {
  const qs = new URLSearchParams({ key, ...params }).toString();
  const res = await fetch(`${BASE}?${qs}`);
  if (!res.ok) throw new Error(`LegiScan ${res.status}: ${await res.text()}`);
  const data = await res.json();
  if (data.status !== 'OK') throw new Error(`LegiScan error: ${JSON.stringify(data)}`);
  return data;
}
