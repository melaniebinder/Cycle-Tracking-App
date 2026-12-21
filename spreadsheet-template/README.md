# Cycle Log & Chart (spreadsheet template)

A ready-made cycle-tracking spreadsheet. It has no Garmin connection. Buyers type
or pick a few values each day, and the chart and summary fill themselves in.

![Cycle Chart tab with synthetic sample data](preview-chart.png)

| File | What it is |
|---|---|
| `Cycle-Log-and-Chart.xlsx` | The blank template: the file you sell. |
| `Cycle-Log-and-Chart-SAMPLE.xlsx` | The same file filled with made-up data, for listing screenshots. |
| `build_template.py` | Rebuilds both files: `python spreadsheet-template/build_template.py`. |

The sample data is synthetic. No real person's data is in either file.

## Tabs

- **Start Here**: three steps, which cells to fill in, an example row, the
  scales, temperature tips, how to open it in Google Sheets, and a disclaimer.
- **Settings**: name, first logging date, °C or °F.
- **Daily Log**: 366 dated rows. Columns:
  - Day 1 of period, flow, temperature, "temp disturbed", LH test, cervical mucus.
  - Six symptoms rated 0–3: cramps, headache, bloating, breast tenderness, acne, fatigue.
  - Mood, energy and sleep rated 1–5.
  - Intercourse, medication, notes.
  - Drop-downs and colour cues. Cycle number and cycle day fill themselves in.
- **Cycle Chart**: one cycle on a paper-style chart, shown as a temperature grid
  with LH, flow, mucus, intercourse and notes rows. It also shows:
  - the coverline (3-over-6 rule);
  - an estimated ovulation column (the day after the LH peak; otherwise, the day
    before the temperature rise).

  Leave the cycle box empty to show the latest cycle. It prints on one landscape page.
- **All Cycles**: every cycle on its own row, lined up by cycle day. It marks
  bleeding, LH peak, estimated ovulation and egg-white mucus, and shades the days
  after ovulation, so cycles are easy to compare. The top line gives the average
  cycle length and when the next period is expected.

  ![All Cycles tab with synthetic sample data](preview-all-cycles.png)
- **Cycle Summary**: one row per cycle (up to 30):
  - start date, length, bleeding days, LH peak, temperature rise, estimated
    ovulation, days after ovulation, coverline;
  - the average of each symptom.

  Below the rows: average, shortest and longest cycle across completed cycles.

## Compatibility

Every result is a formula that Excel 2019+, Microsoft 365, Google Sheets,
LibreOffice and Numbers can all evaluate. The formulas use COUNTIF(S),
AVERAGEIFS, INDEX/MATCH and MINIFS/MAXIFS. Drop-downs are inline lists, and
conditional formatting only refers to cells on its own sheet, so both carry over
when the file is converted to Google Sheets.

To sell a Google Sheets version, upload the xlsx to Drive, choose
**File → Save as Google Sheets**, and share a "make a copy" link
(`…/copy` at the end of the URL).

## Before selling

- Open both files in Excel and in Google Sheets once, and check the drop-downs and colours.
- Use your own product name and branding. "Cycle Log & Chart" is a placeholder.
- Keep the disclaimer: it is not a medical device and not contraception.
