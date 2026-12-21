import type { DayEntry, ISODate } from '../types';
import { daysBetween, isISODate } from './dates';
import { sortEntries } from './storage';

// Entries live only in this browser, and Safari can delete them after seven days of use without
// a visit to the site. This module remembers the last backup so the app can ask for a new one.

const RECORD_KEY = 'cycle-tracker:backup:v1';
const SNOOZE_KEY = 'cycle-tracker:backup-snoozed:v1';

/** Remind when the last backup is at least this old and something changed since. */
export const BACKUP_INTERVAL_DAYS = 7;
/** Without any backup yet, remind once this many days are recorded. */
export const FIRST_BACKUP_ENTRIES = 3;

export interface BackupRecord {
  /** Day of the last backup. Missing for sample data, which needs no backup. */
  date?: ISODate;
  /** Fingerprint of the entries at that moment, to see whether anything changed since. */
  fingerprint: string;
}

export interface BackupStatus {
  lastBackup: ISODate | null;
  /** Something was recorded, changed or removed since the last backup. */
  changed: boolean;
  overdue: boolean;
}

/** Short hash of the entries that doesn't depend on the order of days or fields. */
export function fingerprint(entries: DayEntry[]): string {
  const text = JSON.stringify(
    sortEntries(entries).map((e) => Object.entries(e).sort(([a], [b]) => (a < b ? -1 : 1))),
  );
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${entries.length}-${hash.toString(36)}`;
}

export function backupStatus(entries: DayEntry[], record: BackupRecord | null, today: ISODate): BackupStatus {
  const lastBackup = record?.date ?? null;
  const changed = entries.length > 0 && record?.fingerprint !== fingerprint(entries);
  const overdue =
    changed &&
    (lastBackup ? daysBetween(lastBackup, today) >= BACKUP_INTERVAL_DAYS : entries.length >= FIRST_BACKUP_ENTRIES);
  return { lastBackup, changed, overdue };
}

export function loadBackupRecord(): BackupRecord | null {
  try {
    const record = JSON.parse(localStorage.getItem(RECORD_KEY) ?? 'null') as BackupRecord | null;
    if (typeof record?.fingerprint !== 'string') return null;
    return record.date === undefined || isISODate(record.date) ? record : null;
  } catch {
    return null;
  }
}

export function saveBackupRecord(record: BackupRecord | null): void {
  if (record) localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  else localStorage.removeItem(RECORD_KEY);
}

export const loadSnooze = (): ISODate | null => localStorage.getItem(SNOOZE_KEY);
export const saveSnooze = (today: ISODate): void => localStorage.setItem(SNOOZE_KEY, today);
