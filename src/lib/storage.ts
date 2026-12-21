import type { DayEntry, ISODate } from '../types';
import { todayISO } from './dates';

// v1 keeps all health data in the browser only (localStorage). Nothing leaves the device
// except the Garmin requests the user starts. A server-side store can replace this module later.

const KEY = 'cycle-tracker:entries:v1';

export function loadEntries(): DayEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DayEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveEntries(entries: DayEntry[]): void {
  localStorage.setItem(KEY, JSON.stringify(sortEntries(entries)));
}

export const sortEntries = (entries: DayEntry[]) =>
  [...entries].sort((a, b) => a.date.localeCompare(b.date));

/** Remove empty optional fields so a day with nothing recorded disappears entirely. */
function clean(entry: DayEntry): DayEntry | null {
  const out: DayEntry = { date: entry.date };
  for (const [k, v] of Object.entries(entry) as [keyof DayEntry, unknown][]) {
    if (k === 'date' || v === undefined || v === '' || v === false || Number.isNaN(v)) continue;
    (out as unknown as Record<string, unknown>)[k] = v;
  }
  return Object.keys(out).length > 1 ? out : null;
}

/** Insert or replace one day. Passing an entry with no data removes that day. */
export function upsertEntry(entries: DayEntry[], entry: DayEntry): DayEntry[] {
  const rest = entries.filter((e) => e.date !== entry.date);
  const cleaned = clean(entry);
  return sortEntries(cleaned ? [...rest, cleaned] : rest);
}

/** Merge partial data (e.g. imported temperatures) into existing days without dropping other fields. */
export function mergeEntries(entries: DayEntry[], incoming: Partial<DayEntry>[]): DayEntry[] {
  const byDate = new Map<ISODate, DayEntry>(entries.map((e) => [e.date, e]));
  for (const inc of incoming) {
    if (!inc.date) continue;
    const merged = clean({ ...byDate.get(inc.date), ...inc, date: inc.date });
    if (merged) byDate.set(inc.date, merged);
  }
  return sortEntries([...byDate.values()]);
}

export function exportJSON(entries: DayEntry[], exportedOn: ISODate = todayISO()): string {
  return JSON.stringify({ version: 1, exportedOn, entries: sortEntries(entries) }, null, 2);
}
