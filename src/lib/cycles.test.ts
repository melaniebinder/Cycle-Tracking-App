import { describe, expect, it } from 'vitest';
import { coverline, cycleOvulation, detectCycles, estimateOvulation, nextPeriodEstimate } from './cycles';
import { parseCSV, parseDeviation } from './csv';
import { exportJSON, mergeEntries, upsertEntry } from './storage';
import type { DayEntry } from '../types';

describe('detectCycles', () => {
  it('starts a cycle on the first day of period flow, ignoring spotting', () => {
    const entries: DayEntry[] = [
      { date: '2026-01-01', temperature: 36.4 },
      { date: '2026-01-02', flow: 'spotting' },
      { date: '2026-01-03', flow: 'medium' },
      { date: '2026-01-04', flow: 'heavy' },
      { date: '2026-01-31', flow: 'light' },
      { date: '2026-02-05', temperature: 36.3 },
    ];
    expect(detectCycles(entries)).toEqual([
      { index: 0, start: '2026-01-01', end: '2026-01-02', complete: false },
      { index: 1, start: '2026-01-03', end: '2026-01-30', complete: true },
      { index: 2, start: '2026-01-31', end: '2026-02-05', complete: false },
    ]);
  });

  it('extends the current cycle to the given last day', () => {
    const c = detectCycles([{ date: '2026-03-01', flow: 'heavy' }], '2026-03-10');
    expect(c[0].end).toBe('2026-03-10');
  });
});

describe('coverline', () => {
  const temps = [36.3, 36.4, 36.35, 36.3, 36.45, 36.4, 36.6, 36.65, 36.7];
  const days = temps.map((value, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, value }));

  it('finds the first of three temperatures above the previous six', () => {
    expect(coverline(days)).toEqual({ value: 36.5, shiftDate: '2026-01-07' });
  });

  it('ignores disturbed temperatures', () => {
    const disturbed = days.map((d, i) => (i === 7 ? { ...d, disturbed: true } : d));
    expect(coverline(disturbed)).toBeNull();
  });
});

describe('storage helpers', () => {
  it('upsert with no data removes the day', () => {
    const e = upsertEntry([{ date: '2026-01-01', temperature: 36.5 }], { date: '2026-01-01', notes: '' });
    expect(e).toEqual([]);
  });

  it('keeps a symptom recorded as 0 and drops a cleared one', () => {
    const e = upsertEntry([], { date: '2026-01-01', cramps: 0, headache: undefined });
    expect(e).toEqual([{ date: '2026-01-01', cramps: 0 }]);
    expect(JSON.parse(exportJSON(e)).entries).toEqual(e);
  });

  it('merge keeps existing fields', () => {
    const e = mergeEntries([{ date: '2026-01-01', flow: 'light' }], [{ date: '2026-01-01', skinTempDeviation: -0.2 }]);
    expect(e).toEqual([{ date: '2026-01-01', flow: 'light', skinTempDeviation: -0.2 }]);
  });
});

describe('parseCSV', () => {
  it('reads known columns and converts °F', () => {
    const { entries, errors } = parseCSV(
      'Date,BBT,LH,Flow,Notes\n2026-01-01,97.7,Peak,heavy,"cramps, tired"\nnot-a-date,36.5,,,\n',
    );
    expect(entries).toEqual([{ date: '2026-01-01', temperature: 36.5, lh: 'peak', flow: 'heavy', notes: 'cramps, tired' }]);
    expect(errors).toHaveLength(1);
  });
});

describe('parseCSV symptoms', () => {
  it('reads symptom columns, ignoring blanks and values off the scale', () => {
    const { entries } = parseCSV(
      'date,cramps,breast tenderness,headache,mood,sleep_quality,energy\n2026-01-01,3,0,,5,0,4\n2026-01-02,4,x,1,6,2,\n',
    );
    expect(entries).toEqual([
      { date: '2026-01-01', cramps: 3, breastTenderness: 0, mood: 5, energy: 4 },
      { date: '2026-01-02', headache: 1, sleepQuality: 2 },
    ]);
  });
});

describe('Garmin sleep export', () => {
  // Same layout as Garmin Connect's sleep CSV export; values made up.
  const csv = [
    'Sleep Score 4 Weeks,Score,Resting Heart Rate,Body Battery,Pulse Ox,Respiration,Skin Temp Change,HRV Status,Quality,Duration,Sleep Need,Bedtime,Wake Time',
    "2026-12-05,89,49,68,--,12.67,'-0.5°,78,Good,7h 47min,8h 0min,11:35 PM,7:34 AM",
    '2026-12-04,95,48,74,--,12.85,0°,78,Excellent,8h 18min,8h 0min,11:01 PM,7:19 AM',
    "2026-12-03,78,51,66,--,12.84,'+0.3°,79,Fair,8h 27min,8h 0min,10:23 PM,7:19 AM",
    '2026-12-02,76,48,59,--,12.67,--,82,Fair,7h 28min,7h 30min,10:44 PM,7:07 AM',
  ].join('\n');

  it('reads skin temperature change by date', () => {
    const { entries, errors } = parseCSV(csv);
    expect(errors).toEqual([]);
    expect(entries).toEqual([
      { date: '2026-12-05', skinTempDeviation: -0.5 },
      { date: '2026-12-04', skinTempDeviation: 0 },
      { date: '2026-12-03', skinTempDeviation: 0.3 },
      { date: '2026-12-02' },
    ]);
  });

  it('parses deviation formats', () => {
    expect(parseDeviation("'+0.3°")).toBe(0.3);
    expect(parseDeviation('−0.2 °C')).toBe(-0.2);
    expect(parseDeviation('+0.9°F')).toBe(0.5);
    expect(parseDeviation('--')).toBeUndefined();
  });
});

describe('cycle day 1 markers', () => {
  it('start a cycle on a marked day, even without flow', () => {
    const entries: DayEntry[] = [
      { date: '2026-11-08', skinTempDeviation: -0.5 },
      { date: '2026-12-03', cycleStart: true, skinTempDeviation: 0.3 },
      { date: '2026-12-05', skinTempDeviation: -0.5 },
    ];
    expect(detectCycles(entries)).toEqual([
      { index: 0, start: '2026-11-08', end: '2026-12-02', complete: false },
      { index: 1, start: '2026-12-03', end: '2026-12-05', complete: false },
    ]);
  });

  it('win over a flow start within a week', () => {
    const entries: DayEntry[] = [
      { date: '2026-12-01', flow: 'light' },
      { date: '2026-12-02', flow: 'spotting' },
      { date: '2026-12-03', cycleStart: true, flow: 'medium' },
      { date: '2026-12-31', flow: 'heavy' },
    ];
    expect(detectCycles(entries).filter((c) => c.index > 0).map((c) => c.start)).toEqual(['2026-12-03', '2026-12-31']);
  });
});

describe('estimateOvulation', () => {
  const temps = [36.3, 36.4, 36.35, 36.3, 36.45, 36.4, 36.6, 36.65, 36.7];
  const days = temps.map((value, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, value }));

  it('uses the day before the temperature shift', () => {
    expect(estimateOvulation(days)).toEqual({ date: '2026-01-06', method: 'temperature' });
  });

  it('prefers the day after the first LH peak', () => {
    const withLh = days.map((d, i) => (i === 3 || i === 4 ? { ...d, lh: 'peak' as const } : d));
    expect(estimateOvulation(withLh)).toEqual({ date: '2026-01-05', method: 'lh' });
  });

  it('returns null without a shift or LH peak', () => {
    expect(estimateOvulation(days.slice(0, 5))).toBeNull();
  });
});

describe('multi-cycle helpers', () => {
  const entries: DayEntry[] = [
    { date: '2026-01-01', flow: 'heavy' },
    { date: '2026-01-14', lh: 'peak' },
    { date: '2026-01-29', flow: 'medium' }, // 28-day cycle
    { date: '2026-02-28', flow: 'heavy' }, // 30-day cycle
    { date: '2026-03-05', temperature: 36.4 },
  ];
  const cycles = detectCycles(entries, '2026-03-05');

  it('averages completed cycles and adds the average to the latest start', () => {
    expect(nextPeriodEstimate(cycles)).toEqual({ average: 29, count: 2, date: '2026-03-29' });
  });

  it('has no estimate before a cycle is complete', () => {
    expect(nextPeriodEstimate(detectCycles([{ date: '2026-01-01', flow: 'heavy' }], '2026-01-10'))).toBeNull();
  });

  it('estimates ovulation per cycle', () => {
    const byDate = new Map(entries.map((e) => [e.date, e]));
    expect(cycleOvulation(cycles[0], byDate)).toEqual({ date: '2026-01-15', method: 'lh' });
    expect(cycleOvulation(cycles[1], byDate)).toBeNull();
  });
});
