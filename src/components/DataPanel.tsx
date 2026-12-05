import { useEffect, useRef, useState } from 'react';
import type { DayEntry } from '../types';
import { parseCSV } from '../lib/csv';
import { exportJSON } from '../lib/storage';
import { addDays, todayISO } from '../lib/dates';
import { disconnectGarmin, fetchGarminTemperatures, garminConnectUrl, getGarminStatus, type GarminStatus } from '../lib/garmin';
import { sampleEntries } from '../lib/sample';

interface Props {
  entries: DayEntry[];
  onMerge: (incoming: Partial<DayEntry>[]) => void;
  onReplace: (entries: DayEntry[]) => void;
}

export function DataPanel({ entries, onMerge, onReplace }: Props) {
  const [garmin, setGarmin] = useState<GarminStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getGarminStatus().then(setGarmin);
  }, []);

  const syncGarmin = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const to = todayISO();
      const days = await fetchGarminTemperatures(addDays(to, -90), to);
      onMerge(days);
      setMessage(`Imported ${days.length} nights of skin temperature from Garmin.`);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const importCSV = async (file: File) => {
    const { entries: rows, errors } = parseCSV(await file.text());
    onMerge(rows);
    setMessage(`Imported ${rows.length} rows.` + (errors.length ? ` Skipped ${errors.length}: ${errors.slice(0, 3).join(' ')}` : ''));
  };

  const importJSON = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as { entries?: DayEntry[] };
      if (!Array.isArray(data.entries)) throw new Error();
      if (confirm(`Replace all ${entries.length} recorded days with ${data.entries.length} days from this backup?`)) {
        onReplace(data.entries);
        setMessage(`Restored ${data.entries.length} days.`);
      }
    } catch {
      setMessage('That file is not a Cycle Chart backup.');
    }
  };

  const download = () => {
    const blob = new Blob([exportJSON(entries)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cycle-chart-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <section className="panel data-panel">
      <h2>Data</h2>

      <h3>Garmin</h3>
      {garmin === null && <p className="muted">Checking…</p>}
      {garmin && !garmin.configured && (
        <p className="muted">
          Garmin isn't set up on this server yet. Add your Garmin developer credentials to <code>.env</code> (see README).
        </p>
      )}
      {garmin?.configured && !garmin.connected && (
        <a className="button" href={garminConnectUrl}>Connect Garmin account</a>
      )}
      {garmin?.connected && (
        <div className="row">
          <button onClick={syncGarmin} disabled={busy}>{busy ? 'Syncing…' : 'Sync last 90 days'}</button>
          <button className="link" onClick={() => disconnectGarmin().then(() => getGarminStatus().then(setGarmin))}>Disconnect</button>
        </div>
      )}

      <h3>Import &amp; backup</h3>
      <div className="row wrap">
        <button onClick={() => csvInput.current?.click()}>Import CSV</button>
        <button onClick={download} disabled={!entries.length}>Download backup</button>
        <button onClick={() => jsonInput.current?.click()}>Restore backup</button>
        {!entries.length && <button onClick={() => onReplace(sampleEntries())}>Load sample data</button>}
      </div>
      <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0] && importCSV(e.target.files[0]).finally(() => (e.target.value = ''))} />
      <input ref={jsonInput} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importJSON(e.target.files[0]).finally(() => (e.target.value = ''))} />
      <p className="muted small">
        CSV columns: <code>date, temperature, lh, flow, mucus, disturbed, notes</code>. Your data stays in this browser.
      </p>
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
