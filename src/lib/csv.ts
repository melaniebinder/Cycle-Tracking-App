import { FLOWS, LH_RESULTS, MUCUS_TYPES, type DayEntry } from '../types';
import { isISODate } from './dates';

/**
 * Import a simple CSV. The header row names the columns; recognised headers (case-insensitive):
 *   date, temperature (or temp / bbt), skin_temp_deviation, lh, flow, mucus, disturbed, notes
 * Unknown columns are ignored. Temperatures in °F (> 50) are converted to °C.
 */
export function parseCSV(text: string): { entries: Partial<DayEntry>[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return { entries: [], errors: ['The file has no data rows.'] };

  const header = splitLine(lines[0]).map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
  const idx = {
    date: col('date', 'day', 'calendar_date'),
    temperature: col('temperature', 'temp', 'bbt'),
    skin: col('skin_temp_deviation', 'skin_temperature_deviation', 'deviation'),
    lh: col('lh'),
    flow: col('flow', 'bleeding', 'period'),
    mucus: col('mucus', 'cervical_mucus'),
    disturbed: col('disturbed'),
    notes: col('notes', 'note'),
  };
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
    const skin = parseFloat(get(idx.skin));
    if (!Number.isNaN(skin)) entry.skinTempDeviation = skin;
    const pick = <T extends string>(value: string, allowed: readonly T[]) =>
      allowed.find((a) => a === value.toLowerCase().replace(/[\s-]+/g, ''));
    const lh = pick(get(idx.lh), LH_RESULTS);
    if (lh) entry.lh = lh;
    const flow = pick(get(idx.flow), FLOWS);
    if (flow) entry.flow = flow;
    const mucus = pick(get(idx.mucus), MUCUS_TYPES);
    if (mucus) entry.mucus = mucus;
    if (/^(1|true|yes|y)$/i.test(get(idx.disturbed))) entry.disturbed = true;
    if (get(idx.notes)) entry.notes = get(idx.notes);
    entries.push(entry);
  });
  return { entries, errors };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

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
