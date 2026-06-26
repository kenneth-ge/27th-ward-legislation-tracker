# Chicago Legislation Tracker

A small web app that tracks **new legislation affecting Chicago** at three levels —
**Federal** (Congress.gov), **Illinois State** (LegiScan), and **Cook County** (Legistar) —
and uses AI to filter for Chicago relevance and write a briefing report.

It runs entirely on your computer. No build step, no database to install.

## What it does

A three-column workflow:

1. **New Legislation** (left) — everything downloaded since the last time you ran it.
   The first run defaults to the **last 2 months**.
2. **Filter** button → AI reads each item against an editable **rubric** and keeps only
   the ones related to the City of Chicago, moving them to the middle column.
   You can also move items by hand with the buttons on each card.
3. **Chicago-Related** (middle) — the filtered items.
4. **Summarize** button → AI writes a **briefing report** from the middle column using an
   editable **prompt**, shown in the right column.
5. **Report** (right) — the generated briefing.

The **✎ Edit** buttons let you change the AI rubric and the report prompt at any time.

## Run it

```bash
npm install
npm start
```

Then open **http://localhost:3000**.

Out of the box it runs in **sample mode** — built-in example legislation and a simple
mock AI — so you can see the whole flow with no API keys and no internet.

## Going live with real data

Edit the `.env` file:

| Variable | What it unlocks | Where to get it |
|----------|-----------------|-----------------|
| `CONGRESS_API_KEY` | Real federal bills | https://api.congress.gov/sign-up/ (free) |
| `LEGISCAN_API_KEY` | Real Illinois bills | https://legiscan.com/legiscan (free) |
| `ANTHROPIC_API_KEY` | Real AI filtering + reports (Claude) | https://console.anthropic.com/ |
| `MOCK_ALL` | Set to `0` to allow live data | — |

Cook County (Legistar) needs **no key** — set `MOCK_ALL=0` and it pulls live county data.
Each source independently falls back to sample data if its key is missing, so you can
enable them one at a time.

## How it's built

- **`server.js`** — Express API (download, filter, move, summarize, edit rubric/prompt).
- **`db.js`** — storage via Node's built-in `node:sqlite` (file `data.db`). Tracks the
  last sync time per source so each download is incremental.
- **`sources/`** — one adapter per level (`federal`, `state`, `county`) plus `mock.js`
  sample data. Real API calls are written and ready; they activate when keys are present.
- **`ai.js`** — Claude calls for the rubric judgment and the report, with a keyword-based
  mock used when there's no Anthropic key.
- **`public/`** — the three-column UI (plain HTML/CSS/JS, no framework).

## Resetting

Delete `data.db` to clear all downloaded legislation and start the 2-month window over.
