import { useEffect, useRef, useState } from 'react';
import type { DayEntry } from '../types';
import { parseCSV } from '../lib/csv';
import { exportJSON } from '../lib/storage';
import { addDays, todayISO } from '../lib/dates';
import { fetchGarminDetails, fetchGarminTemperatures, isGarminConfigured } from '../lib/garmin';
import { sampleEntries } from '../lib/sample';

interface Props {
  entries: DayEntry[];
  onMerge: (incoming: Partial<DayEntry>[]) => void;
  onReplace: (entries: DayEntry[]) => void;
}

/** Built as a website without the server (GitHub Pages): no Garmin API, only file import. */
const STATIC_SITE = import.meta.env.VITE_STATIC === 'true';

export function DataPanel({ entries, onMerge, onReplace }: Props) {
  const [garmin, setGarmin] = useState<boolean | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const csvInput = useRef<HTMLInputElement>(null);
  const jsonInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (STATIC_SITE) setGarmin(false);
    else isGarminConfigured().then(setGarmin);
  }, []);

  const syncGarmin = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const to = todayISO();
      const { entries: days, failed, error } = await fetchGarminTemperatures(addDays(to, -89), to);
      onMerge(days);
      if (days.length) {
        setMessage(
          `Imported ${days.length} nights of skin temperature from Garmin.` +
            (failed.length ? ` ${failed.length} nights could not be read.` : ''),
        );
      } else if (failed.length) {
        setMessage(`Garmin didn't send sleep data for ${failed.length} of 90 nights. ${error ?? ''} Tap "Garmin details" for more.`);
      } else {
        setMessage(
          'Garmin sent sleep data but no skin temperature for the last 90 days. Check that your device records it (Garmin Connect → Sleep → Avg Skin Temp Change), or tap "Garmin details".',
        );
      }
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const showDetails = async () => {
    setBusy(true);
    setCopied(false);
    setDetails('Asking Garmin…');
    try {
      setDetails(await fetchGarminDetails());
    } catch (err) {
      setDetails((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const importCSV = async (file: File) => {
    const { entries: rows, errors } = parseCSV(await file.text());
    onMerge(rows);
    const skin = rows.filter((r) => r.skinTempDeviation !== undefined).length;
    setMessage(
      `Imported ${rows.length} rows` +
        (skin ? `, including ${skin} nights of Garmin skin temperature.` : '.') +
        (errors.length ? ` Skipped ${errors.length}: ${errors.slice(0, 3).join(' ')}` : ''),
    );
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
      {garmin === false && (
        <p className="muted">
          In Garmin Connect, export your sleep data (it includes Skin Temp Change), then add the file with{' '}
          <strong>Import CSV</strong> below.
          {!STATIC_SITE && ' Automatic sync needs a Garmin Personal API key on the server (see README).'}
        </p>
      )}
      {garmin && (
        <div className="row wrap">
          <button onClick={syncGarmin} disabled={busy}>{busy ? 'Working…' : 'Sync last 90 nights'}</button>
          <button onClick={showDetails} disabled={busy}>Garmin details</button>
        </div>
      )}
      {garmin && message && <p className="message" role="status">{message}</p>}
      {details && (
        <div className="details">
          <p className="muted small">
            What Garmin returns for last night: field names and types only, none of your values. Safe to copy and share.
          </p>
          <pre>{details}</pre>
          <div className="row">
            <button onClick={() => navigator.clipboard.writeText(details).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>
            <button className="link" onClick={() => setDetails(null)}>Close</button>
          </div>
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
        Import a Garmin Connect sleep export, or a CSV with <code>date, temperature, lh, flow, mucus, disturbed, notes</code> and symptom columns such as <code>cramps</code> or <code>mood</code>. Your data stays in this browser.
      </p>
      {!garmin && message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
