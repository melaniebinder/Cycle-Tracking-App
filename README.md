# Cycle Chart

A web app for charting your menstrual cycle in a simple, spreadsheet-style view you can print or save as a PDF for your health professional.

- **Temperature**: nightly skin temperature pulled from your **Garmin** account, or basal body temperature (BBT) typed in or imported.
- **LH tests, flow, cervical mucus, notes**: recorded per day.
- **Symptoms**: cramps, headache, bloating, breast tenderness, acne and fatigue (0 none to 3 severe), and mood, energy and sleep quality (1 to 5).
- **One chart per cycle**: the temperature curve sits on top, and the rows underneath (date, cycle day, temperature, LH, flow, mucus, symptoms, notes) use the **same day columns**, so everything for a day lines up vertically.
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

## Hosting on GitHub Pages (simplest)

The app works as a plain website: your data stays in your browser, and Garmin data comes in by importing Garmin Connect's sleep export. `.github/workflows/pages.yml` publishes it to GitHub Pages on every push to `main`.

One-time setup, in a browser:

1. In the repository on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Open **Actions → Deploy to GitHub Pages → Run workflow** (or merge anything into `main`).
3. The site is at `https://<your-user>.github.io/Cycle-Tracking-App/`.

Notes:

- No server, no password and no waiting for the server to wake up. The site contains no personal data, because everything you record stays in the browser you use.
- The Garmin **Sync** button is hidden in this version, because it needs a server holding your key (see Render below).
- Data is stored per website: what you recorded on another address (such as Render) doesn't appear here. Move it with **Download backup** there and **Restore backup** here.

## Hosting on Render (with a server, for Garmin sync)

`render.yaml` sets the app up on [Render](https://render.com) as one password-protected web service. Everything can be done in a browser:

1. Make sure the code is on the branch you want to deploy (normally `main`).
2. Sign in to Render with GitHub and give it access to this repository.
3. In Render, choose **New → Blueprint**, pick this repository and branch, and confirm.
4. Render asks for two values:
   - `APP_PASSWORD`: the password for the site. Use a long one; you type it once per browser and Safari can save it.
   - `GARMIN_PERSONAL_API_KEY`: your Garmin Personal API key (see below). You can also leave it empty and add it later under the service's **Environment** tab.
5. Wait for the first deploy, then open the `…onrender.com` address. The browser asks for a user name (anything) and the password.

Notes:

- The site refuses to start without `APP_PASSWORD`, so your Garmin data is never served to an open address. After 10 wrong passwords from one address, that address is blocked for 15 minutes.
- On Render's free plan the service sleeps after about 15 minutes without visits; the next visit takes up to a minute to load.
- Every push to the deployed branch redeploys automatically.
- **Your recorded days stay in the browser you use** (Safari on the iPad), not on Render. Safari can clear a website's stored data if you don't visit it for several weeks, so use **Download backup** in the Data panel regularly and keep the file in iCloud Drive or Files.

## Connecting Garmin

The app uses Garmin's official **Connect Personal API**, which reads your own account's data with a personal key. No developer approval is needed.

1. In Garmin Connect, create a key: [Settings → Personal API key](https://connect.garmin.com/app/settings/personalApiToken). Pick an expiry (30 days to 1 year). Garmin shows the key only once.
2. On Render, set it as `GARMIN_PERSONAL_API_KEY` (see above). When running on your own computer, copy `.env.example` to `.env` and paste the key after `GARMIN_PERSONAL_API_KEY=`. Alternatively, put it alone in `~/.config/garmin/connect-personal-api-key` (the same file Garmin's own `gc-personal` tool uses) and run `chmod 600` on it.
3. Restart the app (Render restarts it for you when you save the setting). The **Data** panel shows **Sync last 90 nights**.

Keep the key private: never commit it (`.env` is git-ignored) or paste it into chats, issues or emails. If it has been exposed, delete it in Garmin Connect and create a new one.

How it works: the server trades the key for an access token (valid up to 24 hours, refreshed automatically) and reads each night from Garmin's daily sleep data. Endpoints follow Garmin's official client, [connect-personal-api-python](https://github.com/garmin/connect-personal-api-python).

Things to know:

- **Garmin does not record absolute BBT.** Compatible watches and the Index Sleep Monitor measure wrist skin temperature during sleep and report it as a **deviation from your personal baseline** (for example −0.15 °C). It shows the same rise after ovulation, but it is not interchangeable with thermometer readings. The chart has a **BBT / Garmin Δ** toggle and never mixes the two on one scale.
- Each date gets the night that ended that morning, the same way a thermometer reading is recorded on waking.
- The skin temperature field isn't named in a public schema, so the server looks for it in the sleep data. To see what your account returns, tap **Garmin details** in the Data panel (or run `npm run garmin:inspect -- 2026-11-20` on a computer). It shows, for last night, whether each Garmin request worked, which field skin temperature is read from, and the **field names and types only** (no values) of the sleep and menstrual-cycle data. It's safe to copy and share if a field needs mapping.

## Importing Garmin's sleep export (works everywhere)

Garmin Connect can export your sleep data as a CSV. That file includes **Skin Temp Change** for each night, and the app imports it as is with **Import CSV**. This works on an iPad and doesn't depend on the Garmin API connection.

- Each date gets the night that ended that morning, as in Garmin's file.
- Values like `'+0.3°` are read as °C. Values marked `°F` are converted.
- Importing again, or importing overlapping exports, updates those nights and keeps everything else you recorded.

## Marking cycles

A cycle starts on a day marked **Cycle day 1**: tap the first day of your period in the chart, tick **Cycle day 1** and save. The cycle then runs until the day before the next cycle day 1, so the current cycle shows "N days so far".

- If you record period flow (light, medium or heavy) without marking day 1, the first day of that flow starts a cycle. A marked day 1 within a week of it takes priority.
- Days before your first marked cycle start are shown without cycle-day numbers, since the app can't know them.
- In a CSV, a `cycle_start` column with `yes` marks day 1.

## Recording symptoms

Pick a number for each symptom in the day form. A symptom you leave alone is "not recorded", which is
different from 0 (none). Tap a selected number again to clear it. In the chart and the printout, a symptom
gets a row only when the cycle shown has something recorded for it.

## Comparing cycles

Switch to **All cycles** above the chart to see every cycle on its own row, lined up by cycle day.
It marks period flow, the LH peak, estimated ovulation and egg-white mucus, and shades the days
after ovulation. The line above the table gives your average cycle length (completed cycles only)
and when the next period is expected: the latest cycle day 1 plus that average. Tap a cycle number
to open its chart.

## Estimated ovulation

Each cycle shows an estimated ovulation day: a dashed line in the chart and a shaded column in the table, with the date in the heading.

- With an LH test marked **peak**, it's the day after the first peak.
- Otherwise it's the last low day before the temperature shift, which the 3-over-6 rule finds (the same rule as the coverline).
- When the next period is known, the heading also gives the number of days from the estimate to that period.

It's an estimate to discuss with a health professional, not a diagnosis or a method of contraception.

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
- `flow`: `spotting | light | medium | heavy`. Without a marked day 1, a new cycle starts on the first day of light, medium or heavy flow. Spotting alone does not start one.
- `cycle_start`: `yes` on cycle day 1.
- `mucus`: `dry | sticky | creamy | watery | eggwhite`
- `cramps`, `headache`, `bloating`, `breast_tenderness`, `acne`, `fatigue`: `0` (none) to `3` (severe)
- `mood`, `energy`, `sleep_quality`: `1` (very low or poor) to `5` (great)

## Privacy

All recorded data is kept **in your browser** (localStorage). Use **Download backup** in the Data panel to save a JSON copy, and **Restore backup** to load it on another browser. The server only reads from Garmin with your key; it stores nothing.

### Backups

Safari can delete what a website stored after seven days of browsing without a visit to that website, so a backup file is the only safe copy.

- The Data panel shows the date of your last backup and whether anything changed since.
- A reminder appears above the chart when you have changes and the last backup is 7 or more days old, or when you have recorded 3 days and never made one. **Not today** hides it until tomorrow. It can only appear while the app is open.
- After a download, the app asks whether the file saved, because the browser doesn't tell it. **No** puts the previous backup date back.
- If your entries are gone, tap **Restore backup** and pick the latest `cycle-chart-….json` file.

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
  auth.ts                  password protection (HTTP Basic auth)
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
