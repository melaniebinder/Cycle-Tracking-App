import type { DayEntry, LHResult } from '../types';
import { addDays, todayISO } from './dates';

/** Five synthetic cycles of demo data plus a current one, ending today. Labelled as sample data in the UI. */
export function sampleEntries(): DayEntry[] {
  const lengths = [29, 27, 31, 28, 26];
  const luteal = [14, 13, 14, 12, 13, 14];
  const total = lengths.reduce((a, b) => a + b, 0) + 6;
  const first = addDays(todayISO(), -(total - 1));
  const out: DayEntry[] = [];
  let cycleStart = 0;
  let cycleIdx = 0;
  // Deterministic pseudo-random noise so the sample looks the same every time.
  let seed = 7;
  const noise = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.14;

  for (let i = 0; i < total; i++) {
    const len = lengths[cycleIdx] ?? 28;
    if (i - cycleStart >= len) (cycleStart = i), cycleIdx++;
    const cd = i - cycleStart + 1;
    const ovulation = (lengths[cycleIdx] ?? 28) - luteal[cycleIdx];
    const date = addDays(first, i);
    const e: DayEntry = { date };
    const base = cd <= ovulation ? 36.35 : 36.35 + Math.min(0.4, (cd - ovulation) * 0.15);
    e.temperature = Math.round((base + noise()) * 100) / 100;
    e.skinTempDeviation = Math.round((e.temperature - 36.5) * 100) / 100;
    if (cd <= 5) e.flow = (['medium', 'heavy', 'medium', 'light', 'spotting'] as const)[cd - 1];
    if (cd >= ovulation - 4 && cd <= ovulation + 1) {
      const lh: LHResult[] = ['negative', 'low', 'high', 'peak', 'high', 'low'];
      e.lh = lh[cd - (ovulation - 4)];
    } else if (cd >= ovulation - 7 && cd < ovulation - 4) e.lh = 'negative';
    if (cd >= ovulation - 3 && cd <= ovulation) e.mucus = cd >= ovulation - 1 ? 'eggwhite' : 'watery';
    else if (cd > 5 && cd < ovulation - 3) e.mucus = 'sticky';
    if (cd === ovulation + 6 && cycleIdx === 0) {
      e.disturbed = true;
      e.notes = 'Late night, 2 glasses of wine';
      e.temperature = Math.round((e.temperature + 0.25) * 100) / 100;
    }
    // Symptoms cluster around the period and the week before it, as a readable example.
    const daysLeft = len - cd;
    if (cd <= 3) e.cramps = ([3, 2, 1] as const)[cd - 1];
    else if (daysLeft <= 1) e.cramps = 1;
    if (cd <= 2 || daysLeft <= 4) e.bloating = daysLeft <= 1 ? 2 : 1;
    if (daysLeft <= 5) e.breastTenderness = daysLeft <= 2 ? 2 : 1;
    if (cd === 1 || daysLeft === 2) e.headache = cd === 1 ? 2 : 1;
    if (cd <= 2 || daysLeft <= 2) e.fatigue = cd === 1 ? 3 : 2;
    e.mood = daysLeft <= 3 ? 2 : cd <= 3 ? 3 : cd % 5 === 0 ? 5 : 4;
    e.energy = cd <= 2 ? 2 : daysLeft <= 3 ? 3 : 4;
    e.sleepQuality = e.disturbed ? 1 : cd % 6 === 0 ? 3 : 4;
    out.push(e);
  }
  return out;
}
