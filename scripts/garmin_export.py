#!/usr/bin/env python3
"""Export nightly skin temperature from your own Garmin Connect account to a CSV
that the Cycle Chart app can import (Data panel → Import CSV).

This uses the unofficial python-garminconnect library, which signs in the same way
the Garmin Connect website does. It is meant for personal use on your own computer:
- your password is only typed into this script, never stored. Garmin returns
  login tokens that are saved in a folder in your home directory (default ~/.garminconnect,
  shared with garmin_mcp), so later runs don't ask again for about 6 months;
- Garmin can change its login at any time and break this script.

Usage:
    pip install -r scripts/requirements-garmin.txt
    python scripts/garmin_export.py                    # last 90 nights
    python scripts/garmin_export.py --from 2026-09-01 --to 2026-12-05
    python scripts/garmin_export.py --raw-dir garmin-raw  # also save Garmin's raw JSON

The temperature for a date is the night that ended that morning, matching how a
thermometer BBT reading is recorded on waking.
"""

from __future__ import annotations

import argparse
import csv
import getpass
import json
import os
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Iterator

# Matches Garmin field names such as "avgSkinTempDeviationC". The exact name is not
# documented, so the script looks for it instead of hard-coding one.
SKIN_TEMP_KEY = re.compile(r"skin.?temp", re.IGNORECASE)
MENSTRUAL_MAX_DAYS = 92


# --- Pure helpers (unit tested in scripts/test_garmin_export.py) -------------------------

def walk_numbers(node: Any, path: str = "") -> Iterator[tuple[str, float]]:
    """Yield (dotted.path, value) for every numeric leaf in a JSON structure."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield from walk_numbers(value, f"{path}.{key}" if path else str(key))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            yield from walk_numbers(value, f"{path}[{i}]")
    elif isinstance(node, (int, float)) and not isinstance(node, bool):
        yield path, float(node)


def find_skin_temp_deviation(sleep: Any) -> tuple[str, float] | None:
    """Find the nightly skin temperature deviation (°C) in a Garmin sleep response.

    Prefers a top-level-ish average deviation in Celsius over per-minute readings,
    and ignores Fahrenheit fields and anything that is not a deviation.
    """
    candidates = []
    for path, value in walk_numbers(sleep):
        leaf = re.sub(r"\[\d+\]", "", path.rsplit(".", 1)[-1])
        if not SKIN_TEMP_KEY.search(leaf):
            continue
        lower = leaf.lower()
        if "deviation" not in lower and "change" not in lower:
            continue
        if lower.endswith("f") or "fahrenheit" in lower:
            continue
        in_list = "[" in path
        score = (
            ("avg" in lower or "average" in lower) * 4
            + (lower.endswith("c") or "celsius" in lower) * 2
            - in_list * 8
            - path.count(".")
        )
        candidates.append((score, path, value))
    if not candidates:
        return None
    _, path, value = max(candidates, key=lambda c: c[0])
    if abs(value) > 5:  # a deviation, not an absolute temperature
        return None
    return path, round(value, 2)


def date_range(start: date, end: date) -> Iterator[date]:
    d = start
    while d <= end:
        yield d
        d += timedelta(days=1)


# --- Garmin ------------------------------------------------------------------------------

def login(token_dir: Path):
    from garminconnect import Garmin  # imported here so --help works without the library

    token_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        client = Garmin()
        client.login(str(token_dir))
        return client
    except Exception:
        pass  # no saved tokens yet, or they expired

    print("Sign in to Garmin Connect (your password is not stored).", file=sys.stderr)
    email = os.environ.get("GARMIN_EMAIL") or input("Email: ").strip()
    password = os.environ.get("GARMIN_PASSWORD") or getpass.getpass("Password: ")
    client = Garmin(email, password, prompt_mfa=lambda: input("Code from Garmin (MFA): ").strip())
    client.login(str(token_dir))
    print(f"Signed in. Tokens saved in {token_dir}", file=sys.stderr)
    return client


def main() -> int:
    today = date.today()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--from", dest="start", type=date.fromisoformat, default=today - timedelta(days=89),
                        help="first date, YYYY-MM-DD (default: 90 days ago)")
    parser.add_argument("--to", dest="end", type=date.fromisoformat, default=today,
                        help="last date, YYYY-MM-DD (default: today)")
    parser.add_argument("--out", type=Path, default=Path("garmin-export.csv"), help="CSV to write (default: garmin-export.csv)")
    parser.add_argument("--tokens", type=Path, default=Path(os.environ.get("GARMINTOKENS", "~/.garminconnect")).expanduser(),
                        help="folder for Garmin login tokens (default: $GARMINTOKENS or ~/.garminconnect)")
    parser.add_argument("--raw-dir", type=Path, help="also save Garmin's raw sleep and cycle JSON here, to inspect field names")
    parser.add_argument("--delay", type=float, default=0.5, help="seconds between requests (default: 0.5)")
    args = parser.parse_args()

    if args.start > args.end:
        parser.error("--from must not be after --to")

    client = login(args.tokens)
    if args.raw_dir:
        args.raw_dir.mkdir(parents=True, exist_ok=True)

    rows: list[tuple[str, float]] = []
    fields_seen: set[str] = set()
    nights = list(date_range(args.start, args.end))
    for i, day in enumerate(nights, 1):
        iso = day.isoformat()
        print(f"\rReading sleep data {i}/{len(nights)} ({iso})", end="", file=sys.stderr)
        try:
            sleep = client.get_sleep_data(iso)
        except Exception as e:  # keep going: one missing night shouldn't stop the export
            print(f"\n  {iso}: {e}", file=sys.stderr)
            continue
        if args.raw_dir:
            (args.raw_dir / f"sleep-{iso}.json").write_text(json.dumps(sleep, indent=2))
        found = find_skin_temp_deviation(sleep)
        if found:
            fields_seen.add(re.sub(r"\[\d+\]", "[]", found[0]))
            rows.append((iso, found[1]))
        time.sleep(args.delay)
    print(file=sys.stderr)

    if args.raw_dir:
        # Garmin's own cycle tracking (period days you logged in Garmin Connect). Saved raw
        # for now; mapping it to the app's flow column needs a look at real responses first.
        cursor = args.start
        while cursor <= args.end:
            window_end = min(cursor + timedelta(days=MENSTRUAL_MAX_DAYS - 1), args.end)
            try:
                data = client.get_menstrual_calendar_data(cursor.isoformat(), window_end.isoformat())
                (args.raw_dir / f"cycle-{cursor}-{window_end}.json").write_text(json.dumps(data, indent=2))
            except Exception as e:
                print(f"  cycle data {cursor}–{window_end}: {e}", file=sys.stderr)
            cursor = window_end + timedelta(days=1)

    with args.out.open("w", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["date", "skin_temp_deviation"])
        writer.writerows(rows)

    print(f"Wrote {len(rows)} nights of skin temperature to {args.out}", file=sys.stderr)
    if fields_seen:
        print(f"Garmin field used: {', '.join(sorted(fields_seen))}", file=sys.stderr)
    else:
        print(
            "No skin temperature found. Check that your device records it (Garmin Connect → Sleep →\n"
            "'Avg Skin Temp Change'), and run again with --raw-dir to see which fields Garmin returns.",
            file=sys.stderr,
        )
    if args.raw_dir:
        print(f"Raw JSON saved in {args.raw_dir}. It contains your health data: keep it private.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
