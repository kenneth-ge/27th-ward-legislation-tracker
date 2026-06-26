// Federal legislation via the Congress.gov API (v3).
// Docs: https://api.congress.gov/  — free key, 5,000 req/hour.
// Falls back to sample data when CONGRESS_API_KEY is not set.
import { mockFederal } from './mock.js';

const BASE = 'https://api.congress.gov/v3';

export async function fetchFederal(sinceISO) {
  const key = process.env.CONGRESS_API_KEY;
  if (!key || process.env.MOCK_ALL === '1') return { usingMock: true, items: mockFederal(sinceISO) };

  const items = [];
  const fromDate = sinceISO.slice(0, 10) + 'T00:00:00Z';
  // Pull recently-updated bills, paging until we pass the cutoff.
  let offset = 0;
  const limit = 250;
  for (let page = 0; page < 8; page++) {
    const url = `${BASE}/bill?fromDateTime=${fromDate}&sort=updateDate+desc`
      + `&limit=${limit}&offset=${offset}&api_key=${key}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Congress.gov ${res.status}: ${await res.text()}`);
    const data = await res.json();
    const bills = data.bills ?? [];
    if (bills.length === 0) break;
    for (const b of bills) {
      items.push({
        source: 'federal',
        source_id: `${b.congress}-${b.type}-${b.number}`,
        identifier: `${b.type} ${b.number}`,
        title: b.title,
        summary: b.latestAction?.text ?? '',
        url: b.url?.replace('api.congress.gov/v3', 'www.congress.gov') ?? null,
        introduced_on: b.introducedDate ?? b.updateDate ?? null,
        last_action: b.latestAction?.text ?? null,
        raw: b,
      });
    }
    offset += limit;
    if (bills.length < limit) break;
  }
  return { usingMock: false, items };
}
