"""Tests for the pure helpers in garmin_export.py. Run: python -m pytest scripts  (or python scripts/test_garmin_export.py)"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from garmin_export import find_skin_temp_deviation  # noqa: E402


def test_prefers_average_celsius_over_per_minute_readings():
    sleep = {
        "dailySleepDTO": {"calendarDate": "2026-11-20", "avgSkinTempDeviationC": -0.23, "avgSkinTempDeviationF": -0.41},
        "wellnessEpochSkinTempDataDTOList": [{"skinTempDeviationC": 0.9}, {"skinTempDeviationC": -1.1}],
    }
    assert find_skin_temp_deviation(sleep) == ("dailySleepDTO.avgSkinTempDeviationC", -0.23)


def test_ignores_absolute_temperatures_and_unrelated_fields():
    assert find_skin_temp_deviation({"dailySleepDTO": {"skinTempC": 33.1, "avgHeartRate": 55}}) is None


def test_returns_none_when_no_skin_temperature():
    assert find_skin_temp_deviation({"dailySleepDTO": {"sleepTimeSeconds": 27000}}) is None
    assert find_skin_temp_deviation({}) is None


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("ok")
