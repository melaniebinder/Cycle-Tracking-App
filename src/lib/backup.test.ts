import { describe, expect, it } from 'vitest';
import { backupStatus, fingerprint } from './backup';
import type { DayEntry } from '../types';

const entries: DayEntry[] = [
  { date: '2026-01-01', flow: 'medium', notes: 'a' },
  { date: '2026-01-02', temperature: 36.4 },
  { date: '2026-01-03', temperature: 36.5 },
];
const record = { date: '2026-01-03', fingerprint: fingerprint(entries) };
const edited = [...entries, { date: '2026-01-04', temperature: 36.6 }];

describe('fingerprint', () => {
  it('ignores the order of days and fields but sees every change', () => {
    expect(fingerprint([entries[2], entries[1], { notes: 'a', flow: 'medium', date: '2026-01-01' }])).toBe(record.fingerprint);
    expect(fingerprint([{ ...entries[0], notes: 'b' }, entries[1], entries[2]])).not.toBe(record.fingerprint);
    expect(fingerprint(entries.slice(1))).not.toBe(record.fingerprint);
  });
});

describe('backupStatus', () => {
  it('asks for a first backup once a few days are recorded', () => {
    expect(backupStatus([], null, '2026-01-04').overdue).toBe(false);
    expect(backupStatus(entries.slice(0, 2), null, '2026-01-04').overdue).toBe(false);
    expect(backupStatus(entries, null, '2026-01-04').overdue).toBe(true);
  });

  it('is overdue 7 days after the last backup, not before', () => {
    expect(backupStatus(edited, record, '2026-01-09')).toEqual({ lastBackup: '2026-01-03', changed: true, overdue: false });
    expect(backupStatus(edited, record, '2026-01-10').overdue).toBe(true);
  });

  it('stays quiet when nothing changed, however old the backup is', () => {
    expect(backupStatus(entries, record, '2026-06-01')).toEqual({ lastBackup: '2026-01-03', changed: false, overdue: false });
  });

  it('does not ask to back up untouched sample data', () => {
    expect(backupStatus(entries, { fingerprint: record.fingerprint }, '2026-06-01').overdue).toBe(false);
  });
});
