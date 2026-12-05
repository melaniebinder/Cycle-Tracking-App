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

Garmin data comes from the official **Garmin Connect Developer Program (Health API)**. You need an approved developer account before the app can connect:

1. Apply at <https://developer.garmin.com/gc-developer-program/>. Approval is manual and can take a while.
2. Register the redirect URL `http://localhost:3001/api/garmin/callback` (or your deployed URL).
3. Copy `.env.example` to `.env` and fill in `GARMIN_CLIENT_ID` and `GARMIN_CLIENT_SECRET`.
4. Restart `npm run dev`. The **Data** panel then shows **Connect Garmin account**, and after that **Sync last 90 days**.

Things to know:

- **Garmin does not record absolute BBT.** Compatible watches and the Index Sleep Monitor measure wrist skin temperature during sleep and report it as a **deviation from your personal baseline** (for example −0.15 °C). It shows the same rise after ovulation, but it is not interchangeable with thermometer readings. The chart has a **BBT / Garmin Δ** toggle and never mixes the two on one scale.
- The Garmin endpoint URLs and response fields are kept together in `server/garmin.ts` (`GARMIN` constant). Garmin publishes the exact specs only to approved partners, so **check them against your developer portal docs** when you get access.
- The OAuth token is stored in `data/garmin-token.json` (git-ignored). This setup is for one user on their own machine.

Until Garmin access is approved, you can enter temperatures by hand or import a CSV.

### Personal alternative: export script (no developer approval)

`scripts/garmin_export.py` reads nightly skin temperature from **your own** Garmin Connect account and writes a CSV you can load with **Import CSV**. It uses the unofficial [python-garminconnect](https://github.com/cyberjunky/python-garminconnect) library (the one behind [garmin_mcp](https://github.com/taxuspt/garmin_mcp)), so it works now, without Garmin's developer program.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r scripts/requirements-garmin.txt
python scripts/garmin_export.py            # last 90 nights → garmin-export.csv
python scripts/garmin_export.py --from 2026-09-01 --to 2026-12-05 --out autumn.csv
```

- The first run asks for your Garmin email, password and MFA code if you use one. The password is not stored. Garmin's login tokens are saved in `~/.garminconnect` (the same folder garmin_mcp uses), so later runs don't ask again for about 6 months.
- Each date gets the night that ended that morning, the same way a thermometer BBT reading is recorded on waking.
- Garmin doesn't document the skin temperature field name, so the script finds it in the sleep data and prints the name it used. If it finds nothing, run it with `--raw-dir garmin-raw` to save Garmin's raw sleep and cycle-tracking JSON and see what your account returns.
- This is for personal use: it is not an official Garmin connection and may stop working if Garmin changes its login. Exported files contain health data and are git-ignored.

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

All recorded data is kept **in your browser** (localStorage). Use **Download backup** in the Data panel to save a JSON copy, and **Restore backup** to load it on another browser. The server only handles the Garmin connection.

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
  index.ts                 Express API (Garmin OAuth + data), serves dist/ in production
  garmin.ts                Garmin OAuth 2.0 PKCE + Health API client
```

## Possible next steps

- Server-side storage and accounts, so data syncs across devices.
- Garmin push/ping webhooks instead of pulling on demand.
- Read-only share link for a clinician, as an alternative to a PDF.
- A multi-cycle overview (cycle lengths, luteal phase length).

## Disclaimer

This app is for record keeping and discussion with a health professional. It does not give medical advice, and the coverline is not a method of contraception.
