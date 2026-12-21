import { FLOWS, LH_RESULTS, MUCUS_TYPES, RATINGS, SEVERITIES, SYMPTOMS, WELLBEING, type DayEntry } from '../types';
import { isISODate } from './dates';

/**
 * Import a simple CSV. The header row names the columns; recognised headers (case-insensitive):
 *   date, temperature (or temp / bbt), skin_temp_deviation, lh, flow, cycle_start, mucus, disturbed, notes,
 *   cramps, headache, bloating, breast_tenderness, acne, fatigue (0-3), mood, energy, sleep_quality (1-5)
 * Unknown columns are ignored. Temperatures in °F (> 50) are converted to °C.
 *
 * Also reads Garmin Connect's sleep export (Sleep → ⋯ → Export): its first column holds the date
 * under a heading like "Sleep Score 4 Weeks", and "Skin Temp Change" holds values like '+0.3°.
 */
export function parseCSV(text: string): { entries: Partial<DayEntry>[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return { entries: [], errors: ['The file has no data rows.'] };

  const header = splitLine(lines[0].replace(/^\uFEFF/, '')).map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const idx = {
    date: col('date', 'day', 'calendar_date'),
    temperature: col('temperature', 'temp', 'bbt'),
    skin: col('skin_temp_deviation', 'skin_temperature_deviation', 'deviation', 'skin_temp_change', 'skin_temperature_change'),
    lh: col('lh'),
    flow: col('flow', 'bleeding', 'period'),
    mucus: col('mucus', 'cervical_mucus'),
    disturbed: col('disturbed'),
    cycleStart: col('cycle_start', 'cycle_day_1', 'period_start'),
    notes: col('notes', 'note'),
  };
  const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
  const symptomCols = SYMPTOMS.map(({ key }) => ({ key, j: col(snake(key)) }));
  const wellbeingCols = WELLBEING.map(({ key }) => ({ key, j: col(snake(key)) }));
  // Garmin's sleep export has no "date" heading: the dates sit in the first column.
  if (idx.date < 0 && isISODate(splitLine(lines[1])[0]?.trim() ?? '')) idx.date = 0;
  if (idx.date < 0) return { entries: [], errors: ['A "date" column is required.'] };

  const entries: Partial<DayEntry>[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((line, i) => {
    const cells = splitLine(line);
    const get = (j: number) => (j >= 0 ? (cells[j] ?? '').trim() : '');
    const date = get(idx.date);
    if (!isISODate(date)) {
      errors.push(`Row ${i + 2}: "${date}" is not a YYYY-MM-DD date.`);
      return;
    }
    const entry: Partial<DayEntry> = { date };
    const temp = parseFloat(get(idx.temperature));
    if (!Number.isNaN(temp)) entry.temperature = temp > 50 ? round2(((temp - 32) * 5) / 9) : temp;
    const skin = parseDeviation(get(idx.skin));
    if (skin !== undefined) entry.skinTempDeviation = skin;
    const pick = <T extends string>(value: string, allowed: readonly T[]) =>
      allowed.find((a) => a === value.toLowerCase().replace(/[\s-]+/g, ''));
    const lh = pick(get(idx.lh), LH_RESULTS);
    if (lh) entry.lh = lh;
    const flow = pick(get(idx.flow), FLOWS);
    if (flow) entry.flow = flow;
    const mucus = pick(get(idx.mucus), MUCUS_TYPES);
    if (mucus) entry.mucus = mucus;
    // Compared as text, so a blank or out-of-range cell is ignored rather than read as 0.
    for (const { key, j } of symptomCols) {
      const v = SEVERITIES.find((n) => String(n) === get(j));
      if (v !== undefined) entry[key] = v;
    }
    for (const { key, j } of wellbeingCols) {
      const v = RATINGS.find((n) => String(n) === get(j));
      if (v !== undefined) entry[key] = v;
    }
    if (/^(1|true|yes|y)$/i.test(get(idx.disturbed))) entry.disturbed = true;
    if (/^(1|true|yes|y)$/i.test(get(idx.cycleStart))) entry.cycleStart = true;
    if (get(idx.notes)) entry.notes = get(idx.notes);
    entries.push(entry);
  });
  return { entries, errors };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Read a temperature change such as '+0.3°, -0.5, 0°, +0.5°F or −0.2 °C.
 * Garmin's export prefixes values with an apostrophe and uses "--" for no data.
 * A change in °F is converted to °C (a difference, so only scaled).
 */
export function parseDeviation(raw: string): number | undefined {
  const s = raw.trim().replace(/^['"]+/, '').replace(/\u2212/g, '-').replace(/\s+/g, '');
  const match = /^([+-]?\d+(?:[.,]\d+)?)°?([CF])?$/i.exec(s);
  if (!match) return undefined;
  const value = Number(match[1].replace(',', '.'));
  return match[2]?.toUpperCase() === 'F' ? round2((value * 5) / 9) : value;
}

/** Split one CSV line, honouring double-quoted fields. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') out.push(cur), (cur = '');
    else cur += ch;
  }
  out.push(cur);
  return out;
}
