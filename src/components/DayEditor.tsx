import { useEffect, useState } from 'react';
import {
  FLOWS, LH_RESULTS, MUCUS_TYPES, RATINGS, SEVERITIES, SYMPTOMS, WELLBEING,
  type DayEntry, type ISODate, type SymptomKey, type WellbeingKey,
} from '../types';
import { formatLong } from '../lib/dates';

interface Props {
  date: ISODate;
  entry?: DayEntry;
  onDateChange: (date: ISODate) => void;
  onSave: (entry: DayEntry) => void;
}

type Scores = Pick<DayEntry, SymptomKey | WellbeingKey>;
const SCORE_KEYS = [...SYMPTOMS, ...WELLBEING].map((s) => s.key);
const scoresOf = (entry?: DayEntry): Scores => Object.fromEntries(SCORE_KEYS.map((k) => [k, entry?.[k]]));

const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.')));

export function DayEditor({ date, entry, onDateChange, onSave }: Props) {
  const [draft, setDraft] = useState({
    temperature: '',
    lh: '',
    flow: '',
    mucus: '',
    disturbed: false,
    cycleStart: false,
    notes: '',
  });
  const [scores, setScores] = useState<Scores>({});

  useEffect(() => {
    setDraft({
      temperature: entry?.temperature?.toString() ?? '',
      lh: entry?.lh ?? '',
      flow: entry?.flow ?? '',
      mucus: entry?.mucus ?? '',
      disturbed: entry?.disturbed ?? false,
      cycleStart: entry?.cycleStart ?? false,
      notes: entry?.notes ?? '',
    });
    setScores(scoresOf(entry));
  }, [date, entry]);

  const set = <K extends keyof typeof draft>(k: K, v: (typeof draft)[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...entry,
      ...scores,
      date,
      temperature: num(draft.temperature),
      lh: (draft.lh || undefined) as DayEntry['lh'],
      flow: (draft.flow || undefined) as DayEntry['flow'],
      mucus: (draft.mucus || undefined) as DayEntry['mucus'],
      disturbed: draft.disturbed,
      cycleStart: draft.cycleStart,
      notes: draft.notes.trim() || undefined,
    });
  };

  return (
    <form className="panel day-editor" onSubmit={submit}>
      <h2>Record a day</h2>
      <label>
        Date
        <input type="date" value={date} required onChange={(e) => e.target.value && onDateChange(e.target.value)} />
      </label>
      <p className="muted">{formatLong(date)}</p>

      <label>
        Basal temperature (°C)
        <input
          inputMode="decimal"
          placeholder="e.g. 36.45"
          value={draft.temperature}
          pattern="^\d{2}([.,]\d{1,2})?$"
          onChange={(e) => set('temperature', e.target.value)}
        />
      </label>
      {entry?.skinTempDeviation !== undefined && (
        <p className="muted">Garmin skin temperature: {entry.skinTempDeviation > 0 ? '+' : ''}{entry.skinTempDeviation.toFixed(2)} °C vs. baseline</p>
      )}
      <label className="check">
        <input type="checkbox" checked={draft.disturbed} onChange={(e) => set('disturbed', e.target.checked)} />
        Temperature disturbed (illness, alcohol, poor sleep…)
      </label>

      <label className="check">
        <input type="checkbox" checked={draft.cycleStart} onChange={(e) => set('cycleStart', e.target.checked)} />
        Cycle day 1 (first day of period)
      </label>

      <Choice label="LH test" value={draft.lh} options={LH_RESULTS} onChange={(v) => set('lh', v)} />
      <Choice label="Flow" value={draft.flow} options={FLOWS} onChange={(v) => set('flow', v)} />
      <Choice label="Cervical mucus" value={draft.mucus} options={MUCUS_TYPES} onChange={(v) => set('mucus', v)} />

      <h3>Symptoms</h3>
      <p className="muted small">0 none · 1 mild · 2 moderate · 3 severe. Tap a number again to clear it.</p>
      {SYMPTOMS.map(({ key, label }) => (
        <Scale key={key} label={label} value={scores[key]} options={SEVERITIES} onChange={(v) => setScores((s) => ({ ...s, [key]: v }))} />
      ))}

      <h3>How you feel</h3>
      <p className="muted small">1 very low or poor · 3 okay · 5 great.</p>
      {WELLBEING.map(({ key, label }) => (
        <Scale key={key} label={label} value={scores[key]} options={RATINGS} onChange={(v) => setScores((s) => ({ ...s, [key]: v }))} />
      ))}

      <label>
        Notes
        <textarea rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Medication, other symptoms, anything to mention…" />
      </label>

      <button type="submit" className="primary">Save day</button>
    </form>
  );
}

/** A row of numbers where nothing is selected until the user picks one, so "0" and "not recorded" stay distinct. */
function Scale<T extends number>({ label, value, options, onChange }: { label: string; value?: T; options: readonly T[]; onChange: (v?: T) => void }) {
  return (
    <div className="scale" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="segmented">
        {options.map((o) => (
          <button type="button" key={o} aria-label={`${label} ${o}`} aria-pressed={value === o} onClick={() => onChange(value === o ? undefined : o)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div className="choice-options">
        {['', ...options].map((o) => (
          <button type="button" key={o || 'none'} className={value === o ? 'selected' : ''} aria-pressed={value === o} onClick={() => onChange(o)}>
            {o || 'none'}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
