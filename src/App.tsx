import { useEffect, useMemo, useState } from 'react';
import type { DayEntry, ISODate } from './types';
import { CycleChart, ChartLegend, type TempMode } from './components/CycleChart';
import { DayEditor } from './components/DayEditor';
import { DataPanel } from './components/DataPanel';
import { AllCycles } from './components/AllCycles';
import { BackupNotice } from './components/BackupNotice';
import { backupStatus, fingerprint, loadBackupRecord, loadSnooze, saveBackupRecord, saveSnooze, type BackupRecord } from './lib/backup';
import { detectCycles, estimateOvulation, nextPeriodEstimate } from './lib/cycles';
import { daysBetween, formatLong, todayISO } from './lib/dates';
import { exportJSON, loadEntries, mergeEntries, saveEntries, sortEntries, upsertEntry } from './lib/storage';

export default function App() {
  const [entries, setEntries] = useState<DayEntry[]>(loadEntries);
  const [selectedDate, setSelectedDate] = useState<ISODate>(todayISO());
  const [cycleIdx, setCycleIdx] = useState<number | null>(null); // null = latest
  const [modePref, setModePref] = useState<TempMode | null>(null); // null = auto
  const [showCoverline, setShowCoverline] = useState(true);
  const [view, setView] = useState<'cycle' | 'all'>('cycle');
  const [patientName, setPatientName] = useState(() => localStorage.getItem('cycle-tracker:name') ?? '');

  const [backup, setBackup] = useState<BackupRecord | null>(loadBackupRecord);
  const [snoozedOn, setSnoozedOn] = useState<ISODate | null>(loadSnooze);
  // The browser doesn't tell whether a download was kept, so the previous record stays at hand for an undo.
  const [pending, setPending] = useState<{ file: string; previous: BackupRecord | null } | null>(null);

  useEffect(() => saveEntries(entries), [entries]);
  useEffect(() => saveBackupRecord(backup), [backup]);
  useEffect(() => localStorage.setItem('cycle-tracker:name', patientName), [patientName]);

  const backupState = useMemo(() => backupStatus(entries, backup, todayISO()), [entries, backup]);

  const downloadBackup = () => {
    const today = todayISO();
    const file = `cycle-chart-${today}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportJSON(entries, today)], { type: 'application/json' }));
    a.download = file;
    a.click();
    // Safari asks before it downloads, so the file has to stay available for a while.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    setPending({ file, previous: pending ? pending.previous : backup });
    setBackup({ date: today, fingerprint: fingerprint(entries) });
  };

  const byDate = useMemo(() => new Map(entries.map((e) => [e.date, e])), [entries]);
  const cycles = useMemo(() => detectCycles(entries, todayISO()), [entries]);
  const cycle = cycles.length ? cycles[cycleIdx ?? cycles.length - 1] ?? cycles[cycles.length - 1] : null;
  const pos = cycle ? cycles.indexOf(cycle) : -1;

  // Auto mode: absolute temperatures if this cycle has any, otherwise Garmin deviations.
  const cycleEntries = cycle ? entries.filter((e) => e.date >= cycle.start && e.date <= cycle.end) : [];
  const hasAbsolute = cycleEntries.some((e) => e.temperature !== undefined);
  const hasDeviation = cycleEntries.some((e) => e.skinTempDeviation !== undefined);
  const mode: TempMode = modePref ?? (hasAbsolute || !hasDeviation ? 'absolute' : 'deviation');

  const ovulation = cycle
    ? estimateOvulation(
        cycleEntries.map((e) => ({
          date: e.date,
          value: mode === 'absolute' ? e.temperature : e.skinTempDeviation,
          disturbed: e.disturbed,
          lh: e.lh,
        })),
      )
    : null;
  // The cycle ends the day before a recorded period start: then the phase after ovulation is known.
  const endsAtPeriod = !!cycle && (cycle.complete || (cycle.index === 0 && cycles.length > 1));
  const afterOvulation = ovulation && endsAtPeriod && cycle ? daysBetween(ovulation.date, cycle.end) : null;

  const next = useMemo(() => nextPeriodEstimate(cycles), [cycles]);
  const lengths = cycles.filter((c) => c.complete).map((c) => daysBetween(c.start, c.end) + 1);
  const avg = lengths.length ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length) : null;

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <h1>Cycle Chart</h1>
          <input
            className="patient-name"
            placeholder="Your name (shown on printouts)"
            value={patientName}
            onChange={(e) => setPatientName(e.target.value)}
          />
        </div>
        <button className="no-print" onClick={() => window.print()} disabled={!cycle}>Print / save as PDF</button>
      </header>

      <BackupNotice
        status={backupState}
        savedAs={pending?.file ?? null}
        snoozed={snoozedOn === todayISO()}
        onBackup={downloadBackup}
        onSnooze={() => {
          saveSnooze(todayISO());
          setSnoozedOn(todayISO());
        }}
        onConfirm={() => setPending(null)}
        onUndo={() => {
          setBackup(pending?.previous ?? null);
          setPending(null);
        }}
      />

      <main className="layout">
        <section className="panel chart-panel">
          {cycle && (
            <div className="segmented view-switch no-print" role="group" aria-label="View">
              <button aria-pressed={view === 'cycle'} onClick={() => setView('cycle')}>One cycle</button>
              <button aria-pressed={view === 'all'} onClick={() => setView('all')}>All cycles</button>
            </div>
          )}
          {cycle && view === 'all' ? (
            <>
              <h2>All cycles</h2>
              <AllCycles
                cycles={cycles}
                entries={byDate}
                next={next}
                onOpenCycle={(c) => {
                  setCycleIdx(cycles.indexOf(c));
                  setView('cycle');
                }}
              />
              <p className="muted small disclaimer">
                For discussion with a health professional. Estimated ovulation and the expected next period are visual aids based on what you logged, not a diagnosis or a method of contraception.
              </p>
            </>
          ) : cycle ? (
            <>
              <div className="chart-toolbar">
                <div className="cycle-nav">
                  <button className="no-print" aria-label="Previous cycle" disabled={pos <= 0} onClick={() => setCycleIdx(pos - 1)}>‹</button>
                  <div>
                    <h2>{cycle.index === 0 ? 'Before your first cycle day 1' : `Cycle ${cycle.index}`}</h2>
                    <p className="muted">
                      {formatLong(cycle.start)} – {formatLong(cycle.end)} · {daysBetween(cycle.start, cycle.end) + 1} days
                      {cycle.complete ? '' : cycle.index > 0 ? ' so far' : ''}
                      {avg && ` · average completed cycle ${avg} days (${lengths.length})`}
                      {next && cycle.index > 0 && !cycle.complete && ` · next period expected around ${formatLong(next.date)}`}
                    </p>
                    {ovulation && (
                      <p className="muted">
                        Estimated ovulation {formatLong(ovulation.date)}
                        {cycle.index > 0 && ` (cycle day ${daysBetween(cycle.start, ovulation.date) + 1})`}
                        {ovulation.method === 'lh' ? ', the day after the LH peak' : ', from the temperature shift'}
                        {afterOvulation !== null && ` · ${afterOvulation} days from then to the next period`}
                      </p>
                    )}
                  </div>
                  <button className="no-print" aria-label="Next cycle" disabled={pos >= cycles.length - 1} onClick={() => setCycleIdx(pos + 1)}>›</button>
                </div>
                <div className="row no-print">
                  <div className="segmented" role="group" aria-label="Temperature source">
                    <button aria-pressed={mode === 'absolute'} onClick={() => setModePref('absolute')}>BBT</button>
                    <button aria-pressed={mode === 'deviation'} onClick={() => setModePref('deviation')}>Garmin Δ</button>
                  </div>
                  <label className="check">
                    <input type="checkbox" checked={showCoverline} onChange={(e) => setShowCoverline(e.target.checked)} />
                    Coverline
                  </label>
                </div>
              </div>
              <CycleChart
                start={cycle.start}
                end={cycle.end}
                entries={byDate}
                mode={mode}
                showCoverline={showCoverline}
                startKnown={cycle.index > 0}
                ovulation={ovulation}
                onSelectDay={(date) => {
                  setSelectedDate(date);
                  // On narrow screens (iPad upright) the form is below the chart: bring it into view.
                  document.querySelector('.day-editor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
              {cycle.index === 0 && (
                <p className="hint no-print">
                  Cycle days start counting from a day marked as cycle day 1. Tap the first day of your period
                  in the chart, tick <strong>Cycle day 1</strong> and save. Do the same for each period start.
                </p>
              )}
              <ChartLegend mode={mode} />
              <p className="muted small disclaimer">
                For discussion with a health professional. The coverline and estimated ovulation are visual aids, not a diagnosis or a method of contraception.
              </p>
            </>
          ) : (
            <div className="empty">
              <h2>No data yet</h2>
              <p className="muted">Record a day, connect Garmin, import a CSV, or load the sample data to see the chart.</p>
              <p className="muted">Had entries here before? The browser may have cleared them. Tap <strong>Restore backup</strong> and pick your latest backup file.</p>
            </div>
          )}
        </section>

        <aside className="sidebar no-print">
          <DayEditor
            date={selectedDate}
            entry={byDate.get(selectedDate)}
            onDateChange={setSelectedDate}
            onSave={(e) => setEntries((prev) => upsertEntry(prev, e))}
          />
          <DataPanel
            entries={entries}
            backup={backupState}
            onBackup={downloadBackup}
            onMerge={(inc) => setEntries((prev) => mergeEntries(prev, inc))}
            onReplace={(all, backedUpOn) => {
              setEntries(sortEntries(all));
              setBackup({ date: backedUpOn, fingerprint: fingerprint(all) });
              setPending(null);
              setCycleIdx(null);
            }}
          />
        </aside>
      </main>
    </div>
  );
}
