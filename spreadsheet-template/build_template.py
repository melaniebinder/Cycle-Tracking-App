"""Build the "Cycle Log & Chart" spreadsheet template.

    python spreadsheet-template/build_template.py

Writes two files next to this script:
  Cycle-Log-and-Chart.xlsx         the blank template (the product)
  Cycle-Log-and-Chart-SAMPLE.xlsx  the same file with synthetic sample data,
                                   for listing screenshots

All results are spreadsheet formulas, so the file works in Excel, Google
Sheets, Numbers and LibreOffice. Recalculate afterwards (LibreOffice) so the
cached values are filled in before the files are opened in a previewer.
"""

from __future__ import annotations

import datetime as dt
import random
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as col
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent

# ---------------------------------------------------------------- styling ---
FONT = "Arial"
INK = "1F2937"
MUTED = "6B7280"
ROSE = "BE185D"
ROSE_SOFT = "FCE7F3"
VIOLET = "7C3AED"
VIOLET_SOFT = "EDE9FE"
TEAL = "0F766E"
TEAL_SOFT = "CCFBF1"
BLUE_SOFT = "E0F2FE"
GREY_FILL = "F3F4F6"
INPUT_FILL = "FFF7D6"
HEADER_FILL = "FDF2F8"
LINE = "E5E7EB"


def font(size=10, bold=False, color=INK, italic=False):
    return Font(name=FONT, size=size, bold=bold, color=color, italic=italic)


def fill(color):
    return PatternFill("solid", start_color=color, end_color=color)


thin = Side(style="thin", color=LINE)
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)
CENTER = Alignment(horizontal="center", vertical="center")
LEFT = Alignment(horizontal="left", vertical="center")
WRAP = Alignment(horizontal="left", vertical="top", wrap_text=True)

FIRST, LAST = 5, 370  # Daily Log data rows: 366 days
LOG = "'Daily Log'!"


def rng(c):
    """Absolute Daily Log range for one column, e.g. 'Daily Log'!$C$5:$C$370."""
    return f"{LOG}${c}${FIRST}:${c}${LAST}"


# Daily Log columns
COLS = [
    # key, header, width, kind
    ("date", "Date", 15, "auto"),
    ("start", "Day 1 of period?", 10, "input"),
    ("cycle", "Cycle #", 7, "auto"),
    ("cday", "Cycle day", 7, "auto"),
    ("flow", "Period flow", 11, "input"),
    ("temp", "Temperature (BBT)", 11, "input"),
    ("dist", "Temp disturbed?", 10, "input"),
    ("lh", "LH test", 10, "input"),
    ("mucus", "Cervical mucus", 11, "input"),
    ("cramps", "Cramps (0-3)", 8, "input"),
    ("headache", "Headache (0-3)", 8, "input"),
    ("bloating", "Bloating (0-3)", 8, "input"),
    ("breasts", "Breast tenderness (0-3)", 9, "input"),
    ("acne", "Acne (0-3)", 8, "input"),
    ("fatigue", "Fatigue (0-3)", 8, "input"),
    ("mood", "Mood (1-5)", 8, "input"),
    ("energy", "Energy (1-5)", 8, "input"),
    ("sleep", "Sleep quality (1-5)", 8, "input"),
    ("sex", "Intercourse", 11, "input"),
    ("meds", "Medication / supplements", 22, "input"),
    ("notes", "Notes", 40, "input"),
    # hidden helpers
    ("h_start", "Last day 1", 11, "helper"),
    ("h_temp", "Temp used", 8, "helper"),
    ("h_shift", "Shift", 6, "helper"),
    ("h_cover", "Coverline", 8, "helper"),
]
C = {key: col(i + 1) for i, (key, *_rest) in enumerate(COLS)}

SYMPTOMS = ["cramps", "headache", "bloating", "breasts", "acne", "fatigue"]
SCALES = ["mood", "energy", "sleep"]

LISTS = {
    "start": "Yes",
    "flow": "Spotting,Light,Medium,Heavy",
    "dist": "Yes",
    "lh": "Negative,Low,High,Peak",
    "mucus": "Dry,Sticky,Creamy,Watery,Egg white",
    "sex": "Protected,Unprotected",
}


# ------------------------------------------------------------- Start Here ---
def build_start(ws):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 22
    for c in "CDEFGH":
        ws.column_dimensions[c].width = 13

    ws["B2"] = "Cycle Log & Chart"
    ws["B2"].font = font(22, True, ROSE)
    ws["B3"] = "Log your cycle in a minute a day. The chart and summary build themselves."
    ws["B3"].font = font(11, color=MUTED)

    row = 5

    def heading(text):
        nonlocal row
        row += 1
        ws.cell(row, 2, text).font = font(13, True, INK)
        row += 1

    def para(text, height=None):
        nonlocal row
        ws.merge_cells(f"B{row}:H{row}")
        cell = ws.cell(row, 2, text)
        cell.font = font(10)
        cell.alignment = WRAP
        ws.row_dimensions[row].height = height or 14 * -(-len(text) // 115) + 3
        row += 1

    heading("Get started in 3 steps")
    steps = [
        ("1. Settings", "Type the date you start logging and pick °C or °F."),
        ("2. Daily Log", "Fill in a row each day. Pick from the drop-downs, skip what you don't track. "
                         "Choose Yes in 'Day 1 of period?' on the first day of each period: that starts a new cycle."),
        ("3. Cycle Chart", "Leave the cycle box empty to see your current cycle, or type a cycle number to look back. "
                           "Print it or share it with your doctor or practitioner."),
    ]
    for title, text in steps:
        ws.cell(row, 2, title).font = font(10, True, ROSE)
        ws.cell(row, 2).alignment = WRAP
        ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=8)
        cell = ws.cell(row, 3, text)
        cell.font = font(10)
        cell.alignment = WRAP
        ws.row_dimensions[row].height = 14 * -(-len(text) // 90) + 4
        row += 1

    heading("Which cells do I fill in?")
    legend = [
        (INPUT_FILL, "Yellow cells on Settings and Cycle Chart: type here."),
        ("FFFFFF", "White columns on Daily Log: type or pick from the drop-down."),
        (GREY_FILL, "Grey cells fill themselves in. Please don't type over them."),
    ]
    for color, text in legend:
        swatch = ws.cell(row, 2, "")
        swatch.fill = fill(color)
        swatch.border = BOX
        ws.merge_cells(start_row=row, start_column=3, end_row=row, end_column=8)
        ws.cell(row, 3, text).font = font(10)
        row += 1

    heading("Example row (what a filled-in day looks like)")
    example = [
        ("Date", "Mon 6 Oct 2025"), ("Day 1 of period?", ""), ("Cycle #", "2"), ("Cycle day", "15"),
        ("Period flow", ""), ("Temperature", "36.72"), ("Temp disturbed?", ""), ("LH test", "Peak"),
        ("Cervical mucus", "Egg white"), ("Cramps", "1"), ("Mood", "4"),
        ("Notes", "Mild side pain"),
    ]
    # two stacked mini tables of 6 columns
    for block in (example[:6], example[6:]):
        for i, (head, value) in enumerate(block):
            h = ws.cell(row, 2 + i, head)
            h.font = font(9, True, MUTED)
            h.fill = fill(HEADER_FILL)
            h.border = BOX
            h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            v = ws.cell(row + 1, 2 + i, value)
            v.font = font(10)
            v.border = BOX
            v.alignment = CENTER
            if head in ("Date", "Cycle #", "Cycle day"):
                v.fill = fill(GREY_FILL)
        ws.row_dimensions[row].height = 26
        row += 3

    heading("Scales")
    para("Symptoms (cramps, headache, bloating, breast tenderness, acne, fatigue): "
         "0 = none, 1 = mild, 2 = moderate, 3 = severe.")
    para("Mood, energy and sleep quality: 1 = very low/poor, 3 = okay, 5 = great.")
    para("LH test: Negative, Low, High, Peak (use what your test strip or monitor shows).")
    para("Cervical mucus: Dry, Sticky, Creamy, Watery, Egg white (stretchy and clear).")

    heading("Taking your temperature (BBT)")
    para("Take it right after waking, before getting up, at about the same time each day, "
         "with a thermometer that shows two decimals.")
    para("Tick 'Temp disturbed?' after a late night, alcohol, illness, travel or a much later wake-up. "
         "Disturbed temperatures show as a hollow dot ○ and are left out of the coverline.")
    para("Wearables (rings, watches) usually give a change from your baseline rather than a temperature. "
         "You can still log it: type the change added to 36.5 (°C) so it plots on the chart, and say so in Notes.")

    heading("Reading the Cycle Chart")
    para("● each day's temperature, ○ a disturbed temperature, ▲/▼ a temperature above or below the grid.")
    para("Blue shading sits below the coverline: the highest of the 6 temperatures before a sustained rise, "
         "plus 0.05 °C (0.1 °F). The rise is found with the 3-over-6 rule: three temperatures in a row "
         "above the six before them.")
    para("The violet column is the estimated ovulation day: the day after your first Peak LH test; "
         "with no Peak logged, the day before the temperature rise.")

    heading("Comparing cycles (All Cycles tab)")
    para("Every cycle sits on its own row, lined up by cycle day, so you can see at a glance whether "
         "your periods, LH peaks and ovulation fall on similar days each cycle. The line at the top gives "
         "your average cycle length and when your next period is likely, once you've logged a full cycle.")

    heading("Using Google Sheets")
    para("Upload the file to Google Drive, open it, then choose File → Save as Google Sheets. "
         "Everything (drop-downs, colours, charts and summary) keeps working. "
         "It also works in Excel, Numbers and LibreOffice.")

    heading("Good to know")
    para("This is a personal log, not a medical device. It does not give medical advice and "
         "must not be used as contraception. Talk to a health professional about anything that worries you.",
         28)
    para("Your data stays in your own file. Nothing is sent anywhere.")

    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


# --------------------------------------------------------------- Settings ---
def build_settings(ws, sample):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions["A"].width = 3
    ws.column_dimensions["B"].width = 30
    ws.column_dimensions["C"].width = 20
    ws.column_dimensions["D"].width = 60

    ws["B2"] = "Settings"
    ws["B2"].font = font(18, True, ROSE)

    rows = [
        (4, "Your name (optional)", sample["name"] if sample else None, "Shown on the chart.", True, None),
        (5, "First day you log", sample["first"] if sample else None,
         "The Daily Log starts on this date and runs for 366 days.", True, "ddd d mmm yyyy"),
        (6, "Temperature unit", "°C", "°C or °F.", True, None),
        (7, "Chart step (per row)", '=IF(C6="°F",0.2,0.1)', "Each row of the temperature grid.", False, "0.0"),
        (8, "Coverline offset", '=IF(C6="°F",0.1,0.05)', "Added to the highest of the 6 low temperatures.", False,
         "0.00"),
    ]
    for r, label, value, note, is_input, fmt in rows:
        ws.cell(r, 2, label).font = font(10, True)
        cell = ws.cell(r, 3, value)
        cell.font = font(11)
        cell.border = BOX
        cell.alignment = LEFT
        cell.fill = fill(INPUT_FILL if is_input else GREY_FILL)
        if fmt:
            cell.number_format = fmt
        ws.cell(r, 4, note).font = font(9, color=MUTED)
        ws.row_dimensions[r].height = 20

    dv = DataValidation(type="list", formula1='"°C,°F"', allow_blank=False)
    dv.add("C6")
    ws.add_data_validation(dv)
    dv = DataValidation(type="date", operator="greaterThan", formula1="36526", allow_blank=True,
                        error="Type a date, e.g. 2026-01-31", errorTitle="Date")
    dv.add("C5")
    ws.add_data_validation(dv)


# -------------------------------------------------------------- Daily Log ---
def build_log(ws, sample_rows):
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 90
    ws["A1"] = "Daily Log"
    ws["A1"].font = font(18, True, ROSE)
    ws["A2"] = ("One row per day. Pick 'Yes' in Day 1 of period? on the first day of each period. "
                "Grey columns fill themselves in.")
    ws["A2"].font = font(9, color=MUTED)

    for i, (key, header, width, kind) in enumerate(COLS, start=1):
        letter = col(i)
        ws.column_dimensions[letter].width = width
        h = ws.cell(4, i, header)
        h.font = font(9, True, INK)
        h.fill = fill(HEADER_FILL)
        h.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        h.border = BOX
        if kind == "helper":
            ws.column_dimensions[letter].hidden = True
    ws.row_dimensions[4].height = 42

    c = C
    for r in range(FIRST, LAST + 1):
        f = {}
        f["date"] = "=IF(Settings!$C$5=\"\",\"\",Settings!$C$5)" if r == FIRST else \
            f'=IF({c["date"]}{r - 1}="","",{c["date"]}{r - 1}+1)'
        count = f'COUNTIF(${c["start"]}${FIRST}:{c["start"]}{r},"Yes")'
        f["cycle"] = f'=IF(OR({c["date"]}{r}="",{c["date"]}{r}>TODAY()),"",IF({count}=0,"",{count}))'
        f["cday"] = f'=IF({c["cycle"]}{r}="","",{c["date"]}{r}-{c["h_start"]}{r}+1)'
        f["h_start"] = (f'=IF({c["start"]}{r}="Yes",{c["date"]}{r},"")' if r == FIRST else
                        f'=IF({c["start"]}{r}="Yes",{c["date"]}{r},{c["h_start"]}{r - 1})')
        f["h_temp"] = (f'=IF(OR({c["cycle"]}{r}="",{c["temp"]}{r}="",{c["dist"]}{r}="Yes"),"",'
                       f'{c["temp"]}{r})')
        if r >= FIRST + 6:
            prev = f'{c["h_temp"]}{r - 6}:{c["h_temp"]}{r - 1}'
            nxt = f'{c["h_temp"]}{r}:{c["h_temp"]}{r + 2}'
            f["h_shift"] = (f'=IF(OR({c["cday"]}{r}="",{c["cday"]}{r}<7),"",'
                            f'IF(AND(COUNT({prev})>=5,COUNT({nxt})=3,{c["cycle"]}{r + 2}={c["cycle"]}{r}),'
                            f'IF(MIN({nxt})>MAX({prev}),1,""),""))')
            f["h_cover"] = f'=IF({c["h_shift"]}{r}=1,MAX({prev})+Settings!$C$8,"")'
        else:
            f["h_shift"] = '=""'
            f["h_cover"] = '=""'

        data = sample_rows.get(r - FIRST, {}) if sample_rows else {}
        for i, (key, _h, _w, kind) in enumerate(COLS, start=1):
            cell = ws.cell(r, i)
            if key in f:
                cell.value = f[key]
            elif key in data:
                cell.value = data[key]
            cell.font = font(10)
            cell.border = BOX
            if kind == "auto":
                cell.fill = fill(GREY_FILL)
            if key == "date":
                cell.number_format = "ddd d mmm yyyy"
                cell.alignment = LEFT
            elif key in ("cycle", "cday"):
                cell.number_format = "0"
                cell.alignment = CENTER
            elif key == "temp":
                cell.number_format = "0.00"
                cell.alignment = CENTER
            elif key == "h_start":
                cell.number_format = "yyyy-mm-dd"
            elif key in ("h_temp", "h_cover"):
                cell.number_format = "0.00"
            elif key == "h_shift":
                cell.number_format = "0"
            elif key in ("meds", "notes"):
                cell.alignment = LEFT
            else:
                cell.alignment = CENTER

    ws.freeze_panes = f"B{FIRST}"
    ws.auto_filter.ref = f"A4:{c['notes']}{LAST}"

    def span(key):
        return f"{c[key]}{FIRST}:{c[key]}{LAST}"

    for key, items in LISTS.items():
        dv = DataValidation(type="list", formula1=f'"{items}"', allow_blank=True)
        dv.add(span(key))
        ws.add_data_validation(dv)
    dv = DataValidation(type="list", formula1='"0,1,2,3"', allow_blank=True)
    dv.add(f"{c['cramps']}{FIRST}:{c['fatigue']}{LAST}")
    ws.add_data_validation(dv)
    dv = DataValidation(type="list", formula1='"1,2,3,4,5"', allow_blank=True)
    dv.add(f"{c['mood']}{FIRST}:{c['sleep']}{LAST}")
    ws.add_data_validation(dv)
    dv = DataValidation(type="decimal", operator="between", formula1="34", formula2="110", allow_blank=True,
                        showErrorMessage=True, errorStyle="warning", errorTitle="Temperature",
                        error="That looks unusual. Use °C (e.g. 36.45) or °F (e.g. 97.6).")
    dv.add(span("temp"))
    ws.add_data_validation(dv)

    def cf(area, formula, fg=None, bg=None, bold=False):
        ws.conditional_formatting.add(area, FormulaRule(
            formula=[formula], fill=fill(bg) if bg else None,
            font=Font(color=fg, bold=bold) if (fg or bold) else None))

    r = FIRST
    cf(f"A{FIRST}:{c['notes']}{LAST}", f'$A{r}=TODAY()', bg="FEF9C3")
    cf(span("start"), f'{c["start"]}{r}="Yes"', fg=ROSE, bg=ROSE_SOFT, bold=True)
    for value, bg, fg in (("Heavy", "F9A8D4", "831843"), ("Medium", "FBCFE8", "9D174D"),
                          ("Light", ROSE_SOFT, ROSE), ("Spotting", "FDF2F8", ROSE)):
        cf(span("flow"), f'{c["flow"]}{r}="{value}"', fg=fg, bg=bg)
    cf(span("lh"), f'{c["lh"]}{r}="Peak"', fg="FFFFFF", bg=VIOLET, bold=True)
    cf(span("lh"), f'{c["lh"]}{r}="High"', fg=VIOLET, bg=VIOLET_SOFT)
    cf(span("mucus"), f'{c["mucus"]}{r}="Egg white"', fg=TEAL, bg=TEAL_SOFT, bold=True)
    cf(span("mucus"), f'{c["mucus"]}{r}="Watery"', fg=TEAL, bg="F0FDFA")
    cf(span("dist"), f'{c["dist"]}{r}="Yes"', fg=MUTED, bg=GREY_FILL)
    sym = f"{c['cramps']}{FIRST}:{c['fatigue']}{LAST}"
    cf(sym, f"{c['cramps']}{r}=3", fg="9A3412", bg="FED7AA", bold=True)
    cf(sym, f"{c['cramps']}{r}=2", fg="9A3412", bg="FFEDD5")

    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "4:4"


# ------------------------------------------------------------ Cycle Chart ---
DAYS = 45
LEVELS = 15
GRID_TOP, GRID_BOTTOM = 13, 13 + LEVELS - 1  # rows 13..27
R_MONTH, R_DATE, R_CDAY = 10, 11, 12
R_TEMP, R_LH, R_FLOW, R_MUCUS, R_SEX, R_NOTES = 28, 29, 30, 31, 32, 33
H_K, H_USED, H_DIST = 40, 41, 42
H_LABELS, H_VALUES = 44, 45
RAW = {"temp": 47, "dist": 48, "lh": 49, "flow": 50, "mucus": 51, "sex": 52, "notes": 53, "meds": 54}
FIRST_DAY_COL = 2
LAST_DAY_COL = FIRST_DAY_COL + DAYS - 1
DL = col(LAST_DAY_COL)  # last day column letter

# scalar helpers in row 45
S = {name: f"${col(i + 2)}${H_VALUES}" for i, name in enumerate(
    ["cycle", "row0", "length", "step", "shift", "cover", "lhpeak", "ovul", "base", "complete", "latest",
     "unit", "name"])}


def build_chart(ws):
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 90
    ws.column_dimensions["A"].width = 19
    for i in range(FIRST_DAY_COL, LAST_DAY_COL + 1):
        ws.column_dimensions[col(i)].width = 3.7

    ws["A1"] = '=IF(Settings!$C$4="","Cycle Chart","Cycle Chart · "&Settings!$C$4)'
    ws["A1"].font = font(18, True, ROSE)
    ws["A2"] = "Leave the yellow box empty to see your latest cycle, or type a cycle number."
    ws["A2"].font = font(9, color=MUTED)

    ws["A3"] = "Cycle to show"
    ws["A3"].font = font(10, True)
    ws.merge_cells("B3:D3")
    ws["B3"].fill = fill(INPUT_FILL)
    ws["B3"].font = font(12, True)
    ws["B3"].alignment = CENTER
    for c3 in ("B3", "C3", "D3"):
        ws[c3].border = BOX
        ws[c3].fill = fill(INPUT_FILL)
    ws["B3"].number_format = "0"
    ws.merge_cells("F3:AE3")
    ws["F3"] = (f'=IF({S["latest"]}=0,"No cycle yet: pick Yes in Day 1 of period? on the Daily Log.",'
                f'"Showing cycle "&{S["cycle"]}&" of "&{S["latest"]}&".")')
    ws["F3"].font = font(9, color=MUTED)
    dv = DataValidation(type="whole", operator="between", formula1="1", formula2="400", allow_blank=True)
    dv.add("B3")
    ws.add_data_validation(dv)

    # summary
    summary = [
        (5, "Starts", f'=IF({S["row0"]}=0,"",INDEX({rng(C["date"])},{S["row0"]}))', "ddd d mmm yyyy"),
        (6, "Length", f'=IF({S["row0"]}=0,"",{S["length"]}&" days"&IF({S["complete"]},""," so far"))', None),
        (7, "Estimated ovulation",
         f'=IF({S["ovul"]}=0,"Not enough data yet",TEXT(INDEX({rng(C["date"])},{S["row0"]}+{S["ovul"]}-1),'
         f'"ddd d mmm")&" · cycle day "&{S["ovul"]}&IF({S["lhpeak"]}>0," · day after the LH peak",'
         f'" · from the temperature rise")&IF({S["complete"]}," · "&({S["length"]}-{S["ovul"]})&'
         f'" days to the next period",""))', None),
        (8, "Coverline", f'=IF({S["cover"]}="","No temperature rise yet (3 over 6)",'
                         f'TEXT({S["cover"]},"0.00")&" "&{S["unit"]})', None),
    ]
    for r, label, formula, fmt in summary:
        ws.cell(r, 1, label).font = font(10, True, MUTED)
        ws.merge_cells(start_row=r, start_column=2, end_row=r, end_column=LAST_DAY_COL)
        cell = ws.cell(r, 2, formula)
        cell.font = font(10, True if r == 7 else False, VIOLET if r == 7 else INK)
        cell.alignment = LEFT
        if fmt:
            cell.number_format = fmt

    # scalars (hidden)
    labels = {
        "cycle": f'=IF($B$3="",{S["latest"]},$B$3)',
        "row0": f'=IFERROR(MATCH({S["cycle"]},{rng(C["cycle"])},0),0)',
        "length": f'=IF({S["row0"]}=0,0,COUNTIF({rng(C["cycle"])},{S["cycle"]}))',
        "step": "=Settings!$C$7",
        "shift": f'=IF({S["row0"]}=0,0,_xlfn.MINIFS({rng(C["cday"])},{rng(C["cycle"])},{S["cycle"]},'
                 f'{rng(C["h_shift"])},1))',
        "cover": f'=IF({S["shift"]}=0,"",SUMIFS({rng(C["h_cover"])},{rng(C["cycle"])},{S["cycle"]},'
                 f'{rng(C["cday"])},{S["shift"]}))',
        "lhpeak": f'=IF({S["row0"]}=0,0,_xlfn.MINIFS({rng(C["cday"])},{rng(C["cycle"])},{S["cycle"]},'
                  f'{rng(C["lh"])},"Peak"))',
        "ovul": f'=IF({S["lhpeak"]}>0,{S["lhpeak"]}+1,IF({S["shift"]}>0,{S["shift"]}-1,0))',
        "base": (f'=IF(COUNT($B${H_USED}:${DL}${H_USED})=0,IF({S["unit"]}="°F",96.8,36),'
                 f'ROUNDDOWN(MIN($B${H_USED}:${DL}${H_USED})/{S["step"]},0)*{S["step"]}-{S["step"]})'),
        "complete": f'=COUNTIF({rng(C["cycle"])},{S["cycle"]}+1)>0',
        "latest": f'=MAX({rng(C["cycle"])})',
        "unit": "=Settings!$C$6",
        "name": "=Settings!$C$4",
    }
    ws.cell(H_LABELS - 1, 1, "Helper cells below: please leave as they are.").font = font(8, color=MUTED)
    for name, formula in labels.items():
        letter = S[name].replace("$", "")[:-len(str(H_VALUES))]
        ws[f"{letter}{H_LABELS}"] = name
        ws[f"{letter}{H_LABELS}"].font = font(8, color=MUTED)
        ws[f"{letter}{H_VALUES}"] = formula
        ws[f"{letter}{H_VALUES}"].font = font(8, color=MUTED)
        ws[f"{letter}{H_VALUES}"].number_format = "0.00" if name in ("step", "cover", "base") else "General"

    # row labels
    row_labels = {R_MONTH: "", R_DATE: "Date", R_CDAY: "Cycle day", R_TEMP: "Temperature", R_LH: "LH",
                  R_FLOW: "Flow", R_MUCUS: "Mucus", R_SEX: "Intercourse", R_NOTES: "Notes",
                  H_K: "k", H_USED: "temp used", H_DIST: "disturbed"}
    for r, text in row_labels.items():
        ws.cell(r, 1, text).font = font(9, True, MUTED)
    for name, r in RAW.items():
        ws.cell(r, 1, f"raw {name}").font = font(8, color=MUTED)

    # temperature level labels, bottom to top
    ws.cell(GRID_BOTTOM, 1, f"={S['base']}")
    for r in range(GRID_BOTTOM - 1, GRID_TOP - 1, -1):
        ws.cell(r, 1, f"=A{r + 1}+{S['step']}")
    for r in range(GRID_TOP, GRID_BOTTOM + 1):
        a = ws.cell(r, 1)
        a.number_format = "0.0"
        a.font = font(8, color=MUTED)
        a.alignment = Alignment(horizontal="right", vertical="center")
        ws.row_dimensions[r].height = 15

    log_cols = {"temp": C["temp"], "dist": C["dist"], "lh": C["lh"], "flow": C["flow"],
                "mucus": C["mucus"], "sex": C["sex"], "notes": C["notes"], "meds": C["meds"]}

    for i in range(FIRST_DAY_COL, LAST_DAY_COL + 1):
        L = col(i)
        k = i - FIRST_DAY_COL + 1
        idx = f"{S['row0']}+{L}${H_K}-1"
        ws[f"{L}{H_K}"] = k
        ws[f"{L}{R_DATE}"] = f'=IF({L}${H_K}>{S["length"]},"",INDEX({rng(C["date"])},{idx}))'
        ws[f"{L}{R_MONTH}"] = (f'=IF({L}{R_DATE}="","",IF(OR({L}${H_K}=1,DAY({L}{R_DATE})=1),'
                               f'TEXT({L}{R_DATE},"mmm"),""))')
        ws[f"{L}{R_CDAY}"] = f'=IF({L}{R_DATE}="","",{L}${H_K})'
        for name, r in RAW.items():
            src = rng(log_cols[name])
            ws[f"{L}{r}"] = (f'=IF({L}${R_DATE}="","",IF(INDEX({src},{idx})="","",INDEX({src},{idx})))')
        ws[f"{L}{R_TEMP}"] = f'=IF({L}{RAW["temp"]}="","",{L}{RAW["temp"]})'
        ws[f"{L}{H_DIST}"] = f'=IF(AND({L}{R_TEMP}<>"",{L}{RAW["dist"]}="Yes"),1,"")'
        ws[f"{L}{H_USED}"] = f'=IF(OR({L}{R_TEMP}="",{L}{H_DIST}=1),"",{L}{R_TEMP})'
        lh = f"{L}{RAW['lh']}"
        ws[f"{L}{R_LH}"] = (f'=IF({lh}="Peak","P",IF({lh}="High","H",IF({lh}="Low","L",'
                            f'IF({lh}="Negative","–",""))))')
        fl = f"{L}{RAW['flow']}"
        ws[f"{L}{R_FLOW}"] = (f'=IF({fl}="Heavy","H",IF({fl}="Medium","M",IF({fl}="Light","L",'
                              f'IF({fl}="Spotting","S",""))))')
        mu = f"{L}{RAW['mucus']}"
        ws[f"{L}{R_MUCUS}"] = (f'=IF({mu}="Egg white","EW",IF({mu}="Watery","W",IF({mu}="Creamy","C",'
                               f'IF({mu}="Sticky","St",IF({mu}="Dry","D","")))))')
        ws[f"{L}{R_SEX}"] = f'=IF({L}{RAW["sex"]}="","","♥")'
        ws[f"{L}{R_NOTES}"] = f'=IF(AND({L}{RAW["notes"]}="",{L}{RAW["meds"]}=""),"","•")'

        for r in range(GRID_TOP, GRID_BOTTOM + 1):
            t = f"{L}${R_TEMP}"
            dot = f'IF(ROUND(({t}-$A{r})/{S["step"]},0)=0,IF({L}${H_DIST}=1,"○","●"),"")'
            if r == GRID_TOP:
                dot = f'IF({t}>$A${GRID_TOP}+{S["step"]}/2,"▲",{dot})'
            if r == GRID_BOTTOM:
                dot = f'IF({t}<$A${GRID_BOTTOM}-{S["step"]}/2,"▼",{dot})'
            ws[f"{L}{r}"] = f'=IF({t}="","",{dot})'

        # styles
        for r in range(R_MONTH, R_NOTES + 1):
            cell = ws[f"{L}{r}"]
            cell.alignment = CENTER
            cell.font = font(9)
            if r >= R_DATE:
                cell.border = BOX
        ws[f"{L}{R_MONTH}"].font = font(8, True, ROSE)
        ws[f"{L}{R_MONTH}"].alignment = LEFT
        ws[f"{L}{R_DATE}"].number_format = "d"
        ws[f"{L}{R_CDAY}"].font = font(9, True)
        ws[f"{L}{R_CDAY}"].fill = fill(GREY_FILL)
        ws[f"{L}{R_TEMP}"].number_format = "0.00"
        ws[f"{L}{R_TEMP}"].font = font(8)
        ws[f"{L}{R_TEMP}"].alignment = Alignment(horizontal="center", vertical="center", text_rotation=90)
        ws[f"{L}{R_SEX}"].font = font(9, color=ROSE)
        for r in range(GRID_TOP, GRID_BOTTOM + 1):
            ws[f"{L}{r}"].font = font(10, color=ROSE)
        for r in (*RAW.values(), H_USED):
            ws[f"{L}{r}"].number_format = "0.00" if r in (RAW["temp"], H_USED) else "General"

    for r in (R_DATE, R_CDAY, R_TEMP, R_LH, R_FLOW, R_MUCUS, R_SEX, R_NOTES):
        ws.cell(r, 1).border = BOX
        ws.cell(r, 1).fill = fill(HEADER_FILL)
    ws.row_dimensions[R_TEMP].height = 34

    first_cell = col(FIRST_DAY_COL)
    grid = f"{first_cell}{GRID_TOP}:{DL}{GRID_BOTTOM}"
    whole = f"{first_cell}{R_DATE}:{DL}{R_NOTES}"

    def cf(area, formula, fg=None, bg=None, bold=False):
        ws.conditional_formatting.add(area, FormulaRule(
            formula=[formula], fill=fill(bg) if bg else None,
            font=Font(color=fg, bold=bold) if (fg or bold) else None))

    g = f"{first_cell}{GRID_TOP}"
    cf(grid, f'{g}="●"', fg="FFFFFF", bg=ROSE, bold=True)
    cf(grid, f'OR({g}="○",{g}="▲",{g}="▼")', fg=ROSE, bg=ROSE_SOFT)
    cf(whole, f'AND({S["ovul"]}>0,{first_cell}${R_CDAY}={S["ovul"]})', bg=VIOLET_SOFT)
    cf(grid, f'AND({S["cover"]}<>"",$A{GRID_TOP}<{S["cover"]},{first_cell}${R_DATE}<>"")', bg=BLUE_SOFT)
    fr = f"{first_cell}{R_FLOW}"
    cf(f"{first_cell}{R_FLOW}:{DL}{R_FLOW}", f'OR({fr}="H",{fr}="M")', fg="831843", bg="F9A8D4", bold=True)
    cf(f"{first_cell}{R_FLOW}:{DL}{R_FLOW}", f'OR({fr}="L",{fr}="S")', fg=ROSE, bg=ROSE_SOFT)
    lr = f"{first_cell}{R_LH}"
    cf(f"{first_cell}{R_LH}:{DL}{R_LH}", f'{lr}="P"', fg="FFFFFF", bg=VIOLET, bold=True)
    cf(f"{first_cell}{R_LH}:{DL}{R_LH}", f'{lr}="H"', fg=VIOLET, bg=VIOLET_SOFT)
    mr = f"{first_cell}{R_MUCUS}"
    cf(f"{first_cell}{R_MUCUS}:{DL}{R_MUCUS}", f'OR({mr}="EW",{mr}="W")', fg=TEAL, bg=TEAL_SOFT, bold=True)

    # legend
    legend = [
        "● temperature   ○ disturbed (left out)   ▲▼ above / below the grid   "
        "Blue: below the coverline   Violet column: estimated ovulation",
        "LH: – negative, L low, H high, P peak   Flow: S spotting, L light, M medium, H heavy   "
        "Mucus: D dry, St sticky, C creamy, W watery, EW egg white   ♥ intercourse   • notes",
        "A visual aid, not a diagnosis. Estimates are based on what you logged.",
    ]
    for j, text in enumerate(legend):
        r = R_NOTES + 2 + j
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=LAST_DAY_COL)
        ws.cell(r, 1, text).font = font(8, color=MUTED, italic=(j == 2))

    for r in list(range(H_K, RAW["meds"] + 1)) + [H_LABELS - 1]:
        ws.row_dimensions[r].hidden = True

    ws.freeze_panes = "B10"
    ws.print_area = f"A1:{DL}{R_NOTES + 4}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4


# ---------------------------------------------------------- Cycle Summary ---
CYCLES = 30


def build_summary(ws):
    ws.sheet_view.showGridLines = False
    ws["A1"] = "Cycle Summary"
    ws["A1"].font = font(18, True, ROSE)
    ws["A2"] = "Fills itself in from the Daily Log. Symptom columns show the average for each cycle."
    ws["A2"].font = font(9, color=MUTED)

    heads = [
        ("Cycle #", 8), ("Start date", 14), ("Length (days)", 9), ("Status", 11),
        ("Bleeding days", 9), ("LH peak (cycle day)", 10), ("Temp rise (cycle day)", 10),
        ("Est. ovulation (cycle day)", 11), ("Est. ovulation date", 13), ("Days after ovulation", 10),
        ("Coverline", 9),
        ("Cramps avg", 8), ("Headache avg", 8), ("Bloating avg", 8), ("Breast tend. avg", 8), ("Acne avg", 8),
        ("Fatigue avg", 8), ("Mood avg", 8), ("Energy avg", 8), ("Sleep avg", 8),
    ]
    for i, (h, w) in enumerate(heads, start=1):
        cell = ws.cell(4, i, h)
        cell.font = font(9, True)
        cell.fill = fill(HEADER_FILL)
        cell.border = BOX
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[col(i)].width = w
    ws.row_dimensions[4].height = 42

    cyc, cday, date = rng(C["cycle"]), rng(C["cday"]), rng(C["date"])
    first, last = 5, 5 + CYCLES - 1
    for r in range(first, last + 1):
        n = r - first + 1
        a = f"$A{r}"
        fx = {
            1: n,
            2: f'=IFERROR(INDEX({date},MATCH({a},{cyc},0)),"")',
            3: f'=IF($B{r}="","",COUNTIF({cyc},{a}))',
            4: f'=IF($B{r}="","",IF(COUNTIF({cyc},{a}+1)>0,"Complete","In progress"))',
            5: (f'=IF($B{r}="","",COUNTIFS({cyc},{a},{rng(C["flow"])},"<>")-'
                f'COUNTIFS({cyc},{a},{rng(C["flow"])},"Spotting"))'),
            6: (f'=IF($B{r}="","",IF(_xlfn.MINIFS({cday},{cyc},{a},{rng(C["lh"])},"Peak")=0,"",'
                f'_xlfn.MINIFS({cday},{cyc},{a},{rng(C["lh"])},"Peak")))'),
            7: (f'=IF($B{r}="","",IF(_xlfn.MINIFS({cday},{cyc},{a},{rng(C["h_shift"])},1)=0,"",'
                f'_xlfn.MINIFS({cday},{cyc},{a},{rng(C["h_shift"])},1)))'),
            8: f'=IF($B{r}="","",IF($F{r}<>"",$F{r}+1,IF($G{r}<>"",$G{r}-1,"")))',
            9: f'=IF(OR($B{r}="",$H{r}=""),"",$B{r}+$H{r}-1)',
            10: f'=IF(OR($H{r}="",$D{r}<>"Complete"),"",$C{r}-$H{r})',
            11: f'=IF(OR($B{r}="",$G{r}=""),"",SUMIFS({rng(C["h_cover"])},{cyc},{a},{cday},$G{r}))',
        }
        for j, key in enumerate(SYMPTOMS + SCALES):
            src = rng(C[key])
            fx[12 + j] = (f'=IF($B{r}="","",IF(COUNTIFS({cyc},{a},{src},"<>")=0,"",'
                          f'AVERAGEIFS({src},{cyc},{a})))')
        for i, value in fx.items():
            cell = ws.cell(r, i, value)
            cell.font = font(10, bold=(i == 1))
            cell.border = BOX
            cell.alignment = CENTER
            cell.number_format = {2: "d mmm yyyy", 9: "d mmm yyyy", 11: "0.00"}.get(
                i, "0.0" if i >= 12 else "0")
            if i == 4:
                cell.number_format = "General"
        ws.conditional_formatting.add(
            f"A{r}:{col(len(heads))}{r}",
            FormulaRule(formula=[f'$D{r}="In progress"'], fill=fill("FFFBEB")))

    ws.freeze_panes = "B5"

    stats_row = last + 2
    ws.cell(stats_row, 1, "Across completed cycles").font = font(11, True, ROSE)
    stats = [
        ("Completed cycles", f'=COUNTIF($D${first}:$D${last},"Complete")', "0"),
        ("Average length (days)", f'=IF(D{stats_row + 1}=0,"",AVERAGEIFS($C${first}:$C${last},'
                                  f'$D${first}:$D${last},"Complete"))', "0.0"),
        ("Shortest cycle (days)", f'=IF(D{stats_row + 1}=0,"",_xlfn.MINIFS($C${first}:$C${last},'
                                  f'$D${first}:$D${last},"Complete"))', "0"),
        ("Longest cycle (days)", f'=IF(D{stats_row + 1}=0,"",_xlfn.MAXIFS($C${first}:$C${last},'
                                 f'$D${first}:$D${last},"Complete"))', "0"),
        ("Average bleeding days", f'=IF(D{stats_row + 1}=0,"",AVERAGEIFS($E${first}:$E${last},'
                                  f'$D${first}:$D${last},"Complete"))', "0.0"),
        ("Average days after ovulation", f'=IF(COUNT($J${first}:$J${last})=0,"",'
                                         f'AVERAGE($J${first}:$J${last}))', "0.0"),
    ]
    for j, (label, formula, fmt) in enumerate(stats, start=1):
        r = stats_row + j
        ws.cell(r, 1, label).font = font(10)
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
        # value in column D so the label can span A:C
        ws.cell(r, 4, formula).font = font(10, True)
        ws.cell(r, 4).number_format = fmt
        ws.cell(r, 4).alignment = CENTER
        ws.cell(r, 4).border = BOX

    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True


# ------------------------------------------------------------- All Cycles ---
SUM = "'Cycle Summary'!"
SUM_FIRST = 5
SUM_STATS = SUM_FIRST + CYCLES + 1  # "Across completed cycles" heading row


def build_overview(ws):
    """Every cycle on one page: one row per cycle, one column per cycle day."""
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 90
    d0 = 4  # first day column (D)
    dn = d0 + DAYS - 1
    last_day = col(dn)
    h_row0, h_ovul = col(dn + 2), col(dn + 3)  # hidden helpers

    ws["A1"] = "All Cycles"
    ws["A1"].font = font(18, True, ROSE)
    completed = f"{SUM}$D${SUM_STATS + 1}"
    average = f"{SUM}$D${SUM_STATS + 2}"
    last_start = f"MAX({SUM}$B${SUM_FIRST}:$B${SUM_FIRST + CYCLES - 1})"
    ws["A2"] = (f'=IF({completed}=0,"Log one full cycle to see your average length and when your next period '
                f'is likely.","Average cycle "&TEXT({average},"0.0")&" days over "&{completed}&'
                f'" completed cycle"&IF({completed}=1,"","s")&" · next period expected around "&'
                f'TEXT({last_start}+ROUND({average},0),"ddd d mmm yyyy"))')
    ws["A2"].font = font(10, True, VIOLET)
    ws["A3"] = ("Each row is one cycle, read left to right from day 1. Compare where bleeding, "
                "the LH peak and ovulation fall from cycle to cycle.")
    ws["A3"].font = font(9, color=MUTED)

    ws.column_dimensions["A"].width = 7
    ws.column_dimensions["B"].width = 12
    ws.column_dimensions["C"].width = 7
    for i in range(d0, dn + 1):
        ws.column_dimensions[col(i)].width = 3.4
    for c_ in (h_row0, h_ovul):
        ws.column_dimensions[c_].hidden = True

    head = 5
    for i, text in enumerate(["Cycle", "Start", "Length"], start=1):
        ws.cell(head, i, text)
    for i in range(d0, dn + 1):
        ws.cell(head, i, i - d0 + 1)
    ws.cell(head, dn + 2, "row")
    ws.cell(head, dn + 3, "ovul")
    for i in range(1, dn + 1):
        cell = ws.cell(head, i)
        cell.font = font(9, True)
        cell.fill = fill(HEADER_FILL)
        cell.border = BOX
        cell.alignment = CENTER
    ws.cell(head - 1, d0, "Cycle day →").font = font(8, color=MUTED)

    flow, lh, mucus = rng(C["flow"]), rng(C["lh"]), rng(C["mucus"])
    first, last = head + 1, head + CYCLES
    for r in range(first, last + 1):
        s = SUM_FIRST + r - first
        ws.cell(r, 1, f"={SUM}A{s}").number_format = "0"
        ws.cell(r, 2, f'=IF({SUM}B{s}="","",{SUM}B{s})').number_format = "d mmm yy"
        ws.cell(r, 3, f'=IF({SUM}C{s}="","",{SUM}C{s})').number_format = "0"
        ws[f"{h_row0}{r}"] = f'=IFERROR(MATCH($A{r},{rng(C["cycle"])},0),0)'
        ws[f"{h_ovul}{r}"] = f'=IF({SUM}H{s}="","",{SUM}H{s})'
        for i in range(1, 4):
            cell = ws.cell(r, i)
            cell.font = font(9, bold=(i == 1))
            cell.alignment = CENTER
            cell.border = BOX
        for i in range(d0, dn + 1):
            L = col(i)
            idx = f"${h_row0}{r}+{L}${head}-1"
            ws[f"{L}{r}"] = (
                f'=IF(OR($C{r}="",{L}${head}>$C{r}),"",'
                f'IF(INDEX({flow},{idx})<>"",LEFT(INDEX({flow},{idx}),1),'
                f'IF({L}${head}=${h_ovul}{r},"O",'
                f'IF(INDEX({lh},{idx})="Peak","P",'
                f'IF(INDEX({mucus},{idx})="Egg white","EW","")))))')
            cell = ws[f"{L}{r}"]
            cell.font = font(8)
            cell.alignment = CENTER
            cell.border = BOX
        ws.row_dimensions[r].height = 16

    grid = f"{col(d0)}{first}:{last_day}{last}"
    g = f"{col(d0)}{first}"

    def cf(formula, fg=None, bg=None, bold=False):
        ws.conditional_formatting.add(grid, FormulaRule(
            formula=[formula], fill=fill(bg) if bg else None,
            font=Font(color=fg, bold=bold) if (fg or bold) else None))

    cf(f'OR({g}="H",{g}="M")', fg="831843", bg="F9A8D4", bold=True)
    cf(f'OR({g}="L",{g}="S")', fg=ROSE, bg=ROSE_SOFT)
    cf(f'{g}="O"', fg="FFFFFF", bg=VIOLET, bold=True)
    cf(f'{g}="P"', fg=VIOLET, bg=VIOLET_SOFT, bold=True)
    cf(f'{g}="EW"', fg=TEAL, bg=TEAL_SOFT, bold=True)
    # after ovulation (luteal phase), then the rest of the cycle
    cf(f'AND(${h_ovul}{first}<>"",{col(d0)}${head}>${h_ovul}{first},{col(d0)}${head}<=$C{first})', bg="FDF2F8")
    cf(f'AND($C{first}<>"",{col(d0)}${head}<=$C{first})', bg="F1F2F4")

    legend_row = last + 2
    ws.merge_cells(start_row=legend_row, start_column=1, end_row=legend_row, end_column=dn)
    ws.cell(legend_row, 1, "H M L S period flow (heavy, medium, light, spotting)   P LH peak   "
                           "O estimated ovulation   EW egg-white mucus   Pale pink: after ovulation   "
                           "The row ends on the cycle's last day.").font = font(8, color=MUTED)
    ws.merge_cells(start_row=legend_row + 1, start_column=1, end_row=legend_row + 1, end_column=dn)
    ws.cell(legend_row + 1, 1, "Estimates are based on what you logged. A visual aid, not a diagnosis.").font = \
        font(8, color=MUTED, italic=True)

    ws.freeze_panes = f"{col(d0)}{first}"
    ws.print_area = f"A1:{last_day}{legend_row + 1}"
    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins.left = ws.page_margins.right = 0.4


# ------------------------------------------------------------ sample data ---
def sample_data(today: dt.date):
    """Synthetic, made-up cycles for the listing screenshots."""
    rnd = random.Random(7)
    lengths = [29, 27, 31, 28, 26, 30, 27, 28]
    first = today - dt.timedelta(days=sum(lengths[:-1]) + 9)
    rows: dict[int, dict] = {}
    offset = 0
    for n, length in enumerate(lengths):
        ovul = length - rnd.choice([12, 13, 14])  # cycle day of ovulation
        for d in range(1, length + 1):
            date = first + dt.timedelta(days=offset)
            if date >= today:
                break
            row: dict = {}
            if d == 1:
                row["start"] = "Yes"
            if d <= 5:
                row["flow"] = ["Medium", "Heavy", "Medium", "Light", "Spotting"][d - 1]
            base = 36.30 if d <= ovul else 36.68
            if d == ovul + 1:
                base = 36.55
            temp = round(base + rnd.uniform(-0.08, 0.08), 2)
            if rnd.random() < 0.05:
                row["dist"] = "Yes"
                temp = round(temp + 0.25, 2)
            if rnd.random() > 0.06:
                row["temp"] = temp
            if ovul - 5 <= d <= ovul + 1:
                row["lh"] = {ovul - 1: "Peak", ovul - 2: "High", ovul: "High"}.get(d, "Low")
            elif ovul - 8 <= d < ovul - 5:
                row["lh"] = "Negative"
            if 6 <= d:
                if ovul - 2 <= d <= ovul:
                    row["mucus"] = "Egg white"
                elif ovul - 4 <= d < ovul - 2:
                    row["mucus"] = "Watery"
                elif ovul - 7 <= d < ovul - 4:
                    row["mucus"] = "Creamy"
                elif d > ovul + 1:
                    row["mucus"] = "Sticky" if d < ovul + 5 else "Dry"
            if d <= 2:
                row["cramps"] = rnd.choice([2, 3])
            elif d <= 4:
                row["cramps"] = 1
            if d >= length - 4:
                row["bloating"] = rnd.choice([1, 2])
                row["breasts"] = rnd.choice([1, 2])
                row["mood"] = rnd.choice([2, 3])
            else:
                row["mood"] = rnd.choice([3, 4, 4, 5])
            row["energy"] = 2 if d <= 2 else rnd.choice([3, 4])
            row["sleep"] = rnd.choice([3, 4, 4, 5])
            if rnd.random() < 0.08:
                row["headache"] = rnd.choice([1, 2])
            if d <= 2:
                row["fatigue"] = 2
            if rnd.random() < 0.1:
                row["sex"] = rnd.choice(["Protected", "Unprotected"])
            if d == 1:
                row["meds"] = "Ibuprofen 400 mg"
            if row.get("dist"):
                row["notes"] = "Late night"
            elif d == ovul - 1:
                row["notes"] = "Mild pain on one side"
            rows[offset] = row
            offset += 1
    return {"name": "Sample", "first": first, "show": len(lengths) - 1}, rows


# ------------------------------------------------------------------- main ---
def build(path: Path, sample: dict | None, rows: dict | None):
    wb = Workbook()
    start = wb.active
    start.title = "Start Here"
    build_start(start)
    build_settings(wb.create_sheet("Settings"), sample)
    build_log(wb.create_sheet("Daily Log"), rows)
    chart = wb.create_sheet("Cycle Chart")
    build_chart(chart)
    if sample:
        chart["B3"] = sample["show"]  # show a finished cycle in the listing screenshots
    build_summary(wb.create_sheet("Cycle Summary"))
    build_overview(wb.create_sheet("All Cycles", index=4))
    for ws in wb.worksheets:
        ws.sheet_properties.tabColor = {"Start Here": ROSE, "Settings": "F59E0B", "Daily Log": TEAL,
                                        "Cycle Chart": VIOLET, "All Cycles": "DB2777",
                                        "Cycle Summary": "0284C7"}[ws.title]
    wb.active = 0
    wb.save(path)
    print("wrote", path)


if __name__ == "__main__":
    today = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date.today()
    build(OUT / "Cycle-Log-and-Chart.xlsx", None, None)
    meta, rows = sample_data(today)
    build(OUT / "Cycle-Log-and-Chart-SAMPLE.xlsx", meta, rows)
