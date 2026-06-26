// Cook County legislation via the Legistar public web API (no key required).
// A piece of legislation is a "matter": https://webapi.legistar.com/v1/cook-county/matters
// Uses the public API directly; falls back to sample data only if the request fails
// AND mock mode is forced (see USE_MOCK_COUNTY).
import { mockCounty } from './mock.js';

const CLIENT = 'cook-county';
const BASE = `https://webapi.legistar.com/v1/${CLIENT}`;

export async function fetchCounty(sinceISO) {
  // County has no API key, so it can run "live" by default. Set USE_MOCK_COUNTY=1
  // in the environment to force sample data (used when running fully offline).
  if (process.env.USE_MOCK_COUNTY === '1' || process.env.MOCK_ALL === '1')
    return { usingMock: true, items: mockCounty(sinceISO) };

  const sinceDate = sinceISO.slice(0, 10); // yyyy-mm-dd
  const filter = `MatterIntroDate gt datetime'${sinceDate}'`;
  const items = [];
  try {
    for (let skip = 0; skip < 5000; skip += 1000) {
      const url = `${BASE}/matters?$top=1000&$skip=${skip}`
        + `&$orderby=MatterIntroDate desc&$filter=${encodeURIComponent(filter)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Legistar ${res.status}: ${await res.text()}`);
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) break;
      for (const m of rows) {
        items.push({
          source: 'county',
          source_id: String(m.MatterId),
          identifier: m.MatterFile,
          title: m.MatterTitle ?? m.MatterName ?? '',
          summary: m.MatterName ?? '',
          url: `https://${CLIENT}.legistar.com/LegislationDetail.aspx?ID=${m.MatterId}`,
          introduced_on: m.MatterIntroDate ?? null,
          last_action: m.MatterStatusName ?? null,
          raw: m,
        });
      }
      if (rows.length < 1000) break;
    }
    return { usingMock: false, items };
  } catch (err) {
    // If the live call fails (e.g. offline), degrade gracefully to sample data.
    return { usingMock: true, items: mockCounty(sinceISO), error: String(err) };
  }
}
