import { describe, expect, it } from 'vitest';
import { coverline, detectCycles } from './cycles';
import { parseCSV } from './csv';
import { mergeEntries, upsertEntry } from './storage';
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
