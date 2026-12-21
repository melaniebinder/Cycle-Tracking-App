import type { Cycle, DayEntry, ISODate } from '../types';
import { addDays, dateRange, daysBetween } from './dates';

/** Spotting alone does not start a cycle; light, medium or heavy flow does. */
export const isPeriodFlow = (entry: DayEntry | undefined) =>
  !!entry?.flow && entry.flow !== 'spotting';

/**
 * Split recorded days into cycles.
 *
 * A cycle starts on a day marked as cycle day 1. Days not marked also start one when they are
 * the first day of period flow (light, medium or heavy, not preceded by period flow), unless a
 * marked day 1 is within a week of them: the marker wins, so a flow logged a day early or late
 * doesn't create a second cycle.
 */
export function detectCycles(entries: DayEntry[], lastDay?: ISODate): Cycle[] {
  if (entries.length === 0) return [];
  const byDate = new Map(entries.map((e) => [e.date, e]));
  const dates = [...byDate.keys()].sort();
  const end = lastDay && lastDay > dates[dates.length - 1] ? lastDay : dates[dates.length - 1];

  const marked = dates.filter((d) => byDate.get(d)?.cycleStart);
  const fromFlow = dates.filter(
    (d) =>
      isPeriodFlow(byDate.get(d)) &&
      !isPeriodFlow(byDate.get(addDays(d, -1))) &&
      !marked.some((m) => Math.abs(daysBetween(m, d)) <= 7),
  );
  const starts = [...new Set([...marked, ...fromFlow])].sort();

  const cycles: Cycle[] = [];
  if (starts.length === 0 || dates[0] < starts[0]) {
    cycles.push({
      index: 0,
      start: dates[0],
      end: starts.length ? addDays(starts[0], -1) : end,
      complete: false,
    });
  }
  starts.forEach((start, i) => {
    const next = starts[i + 1];
    cycles.push({
      index: i + 1,
      start,
      end: next ? addDays(next, -1) : end,
      complete: !!next,
    });
  });
  return cycles;
}

/**
 * Coverline by the common "3 over 6" rule: the first day whose temperature is higher than
 * each of the 6 preceding recorded temperatures, followed by two more days above that maximum.
 * Returns the coverline (max of the 6 lower temps + 0.05 °C) and the first high day, or null.
 *
 * Shown on the chart as a visual aid only. It is not a diagnosis or contraception method.
 */
export function coverline(
  days: { date: ISODate; value?: number; disturbed?: boolean }[],
): { value: number; shiftDate: ISODate } | null {
  const usable = days.filter((d): d is { date: ISODate; value: number; disturbed?: boolean } =>
    d.value !== undefined && !d.disturbed,
  );
  for (let i = 6; i + 2 < usable.length; i++) {
    const lowMax = Math.max(...usable.slice(i - 6, i).map((d) => d.value));
    if (usable.slice(i, i + 3).every((d) => d.value > lowMax)) {
      return { value: Math.round((lowMax + 0.05) * 100) / 100, shiftDate: usable[i].date };
    }
  }
  return null;
}

export interface OvulationEstimate {
  date: ISODate;
  /** 'lh': the day after the first LH peak. 'temperature': the last low day before the temperature shift. */
  method: 'lh' | 'temperature';
}

/**
 * Estimate the ovulation day of one cycle. Visual aid only.
 *
 * - With an LH test marked "peak", ovulation is estimated the day after the first peak,
 *   since it usually follows the LH surge within a day or two.
 * - Otherwise, from temperature: the day before the shift found by the 3-over-6 rule
 *   (the last low day before temperatures stay higher).
 */
export function estimateOvulation(
  days: { date: ISODate; value?: number; disturbed?: boolean; lh?: DayEntry['lh'] }[],
): OvulationEstimate | null {
  const peak = days.find((d) => d.lh === 'peak');
  if (peak) return { date: addDays(peak.date, 1), method: 'lh' };
  const shift = coverline(days);
  return shift ? { date: addDays(shift.shiftDate, -1), method: 'temperature' } : null;
}

/**
 * Estimated ovulation for one cycle, from the days recorded in it. Uses absolute temperatures
 * when the cycle has any, otherwise Garmin's skin-temperature deviation.
 */
export function cycleOvulation(cycle: Cycle, byDate: Map<ISODate, DayEntry>): OvulationEstimate | null {
  const entries = dateRange(cycle.start, cycle.end).flatMap((d) => byDate.get(d) ?? []);
  const absolute = entries.some((e) => e.temperature !== undefined);
  return estimateOvulation(
    entries.map((e) => ({
      date: e.date,
      value: absolute ? e.temperature : e.skinTempDeviation,
      disturbed: e.disturbed,
      lh: e.lh,
    })),
  );
}

export interface NextPeriodEstimate {
  /** Average length of completed cycles, in days (one decimal). */
  average: number;
  /** Number of completed cycles the average is based on. */
  count: number;
  /** Start of the latest cycle plus the rounded average. */
  date: ISODate;
}

/** When the next period is likely, from the average length of completed cycles. Null without one. */
export function nextPeriodEstimate(cycles: Cycle[]): NextPeriodEstimate | null {
  const complete = cycles.filter((c) => c.index > 0 && c.complete);
  const latest = cycles.filter((c) => c.index > 0).at(-1);
  if (!complete.length || !latest) return null;
  const mean = complete.reduce((sum, c) => sum + daysBetween(c.start, c.end) + 1, 0) / complete.length;
  return {
    average: Math.round(mean * 10) / 10,
    count: complete.length,
    date: addDays(latest.start, Math.round(mean)),
  };
}
