# Cycle Chart

A web app for charting your menstrual cycle in a simple, spreadsheet-style view you can print or save as a PDF for your health professional.

- **Temperature**: nightly skin temperature pulled from your **Garmin** account, or basal body temperature (BBT) typed in or imported.
- **LH tests, flow, cervical mucus, notes**: recorded per day.
- **One chart per cycle**: the temperature curve sits on top, and the rows underneath (date, cycle day, temperature, LH, flow, mucus, notes) use the **same day columns**, so everything for a day lines up vertically.
- **Coverline** (3-over-6 rule), drawn as a visual aid. You can turn it off.
- **Print / save as PDF**: a clean landscape layout without the editing controls.

## Getting started

```bash
npm install
npm run dev        # web app on http://localhost:5173, API on http://localhost:3001
```

Open the app and click **Load sample data** to see a filled-in chart.

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server + API server with reload |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript checks for the app and the server |
| `npm run build` / `npm start` | Production build, served by the API server on one port |

## Connecting Garmin

The app uses Garmin's official **Connect Personal API**, which reads your own account's data with a personal key. No developer approval is needed.

1. In Garmin Connect, create a key: [Settings → Personal API key](https://connect.garmin.com/app/settings/personalApiToken). Pick an expiry (30 days to 1 year). Garmin shows the key only once.
2. On your computer, copy `.env.example` to `.env` and paste the key after `GARMIN_PERSONAL_API_KEY=`. Alternatively, put it alone in `~/.config/garmin/connect-personal-api-key` (the same file Garmin's own `gc-personal` tool uses) and run `chmod 600` on it.
3. Restart `npm run dev`. The **Data** panel shows **Sync last 90 nights**.

Keep the key private: never commit it (`.env` is git-ignored) or paste it into chats, issues or emails. If it has been exposed, delete it in Garmin Connect and create a new one.

How it works: the server trades the key for an access token (valid up to 24 hours, refreshed automatically) and reads each night from Garmin's daily sleep data. Endpoints follow Garmin's official client, [connect-personal-api-python](https://github.com/garmin/connect-personal-api-python).

Things to know:

- **Garmin does not record absolute BBT.** Compatible watches and the Index Sleep Monitor measure wrist skin temperature during sleep and report it as a **deviation from your personal baseline** (for example −0.15 °C). It shows the same rise after ovulation, but it is not interchangeable with thermometer readings. The chart has a **BBT / Garmin Δ** toggle and never mixes the two on one scale.
- Each date gets the night that ended that morning, the same way a thermometer reading is recorded on waking.
- The skin temperature field isn't named in a public schema, so the server looks for it in the sleep data. To check what your account returns, run:

  ```bash
  npm run garmin:inspect -- 2026-11-20
  ```

  It prints which field it reads skin temperature from, and the **field names and types only** (no values) of the sleep and menstrual-cycle responses. That output is safe to share if a field needs mapping.

## Importing a CSV

The header row decides which columns are read (case-insensitive, extra columns are ignored):

```csv
date,temperature,lh,flow,mucus,disturbed,notes
2026-11-02,36.36,,medium,,,
2026-11-13,36.33,peak,,eggwhite,,
2026-11-20,36.95,,,,yes,"fever, cold"
```

- `temperature` (also `temp`, `bbt`): °C. Values above 50 are treated as °F and converted.
- `skin_temp_deviation`: °C deviation (Garmin-style).
- `lh`: `negative | low | high | peak`
- `flow`: `spotting | light | medium | heavy`. A new cycle starts on the first day of light, medium or heavy flow. Spotting alone does not start one.
- `mucus`: `dry | sticky | creamy | watery | eggwhite`

## Privacy

All recorded data is kept **in your browser** (localStorage). Use **Download backup** in the Data panel to save a JSON copy, and **Restore backup** to load it on another browser. The server only reads from Garmin with your key; it stores nothing.

## Project layout

```
src/
  App.tsx                  page layout, cycle navigation
  components/CycleChart.tsx  the SVG chart + spreadsheet rows
  components/DayEditor.tsx   form for recording a day
  components/DataPanel.tsx   Garmin, CSV import, backup/restore
  lib/cycles.ts            cycle detection and coverline (unit tested)
  lib/csv.ts, storage.ts, dates.ts, garmin.ts, sample.ts
server/
  index.ts                 Express API for Garmin data, serves dist/ in production
  garmin.ts                Garmin Personal API client (key → token → data)
  skinTemp.ts              finds skin temperature in Garmin's sleep data (unit tested)
  inspect.ts               npm run garmin:inspect
```

## Possible next steps

- Server-side storage and accounts, so data syncs across devices.
- Import period days from Garmin's own cycle tracking into the Flow row.
- Read-only share link for a clinician, as an alternative to a PDF.
- A multi-cycle overview (cycle lengths, luteal phase length).

## Disclaimer

This app is for record keeping and discussion with a health professional. It does not give medical advice, and the coverline is not a method of contraception.
