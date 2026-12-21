import { Fragment, useMemo, useState } from 'react';
import type { DayEntry, ISODate, LHResult, Flow, Mucus } from '../types';
import { LH_RESULTS, SYMPTOMS, WELLBEING } from '../types';
import { coverline, type OvulationEstimate } from '../lib/cycles';
import { dateRange, formatShort, parseISO } from '../lib/dates';

export type TempMode = 'absolute' | 'deviation';

interface Props {
  start: ISODate;
  end: ISODate;
  entries: Map<ISODate, DayEntry>;
  mode: TempMode;
  showCoverline: boolean;
  /** False for the days before the first known cycle start: their cycle days are unknown. */
  startKnown: boolean;
  ovulation: OvulationEstimate | null;
  onSelectDay: (date: ISODate) => void;
}

// Layout: one column per day. The temperature plot and the spreadsheet rows below it share the
// same columns, so a day's temperature, LH result, flow and notes always line up vertically.
const COL = 30;
const GUTTER = 96;
const PLOT_H = 240;
const PLOT_PAD = 24;
const ROW_H = 24;
const ROWS = ['Date', 'Cycle day', 'Temp', 'LH', 'Flow', 'Mucus'];

const monthFmt = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });

const LH_LABEL: Record<LHResult, string> = { negative: '–', low: 'low', high: 'high', peak: 'PK' };
const FLOW_LABEL: Record<Flow, string> = { spotting: 'sp', light: 'L', medium: 'M', heavy: 'H' };
const MUCUS_LABEL: Record<Mucus, string> = { dry: 'dry', sticky: 'stk', creamy: 'crm', watery: 'wat', eggwhite: 'EW' };

export function CycleChart({ start, end, entries, mode, showCoverline, startKnown, ovulation, onSelectDay }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const days = useMemo(() => dateRange(start, end), [start, end]);
  const valueOf = (e?: DayEntry) => (mode === 'absolute' ? e?.temperature : e?.skinTempDeviation);

  const points = days.map((date, i) => {
    const e = entries.get(date);
    return { i, date, value: valueOf(e), disturbed: e?.disturbed };
  });
  const values = points.flatMap((p) => (p.value === undefined ? [] : [p.value]));

  // Symptom rows appear only when this cycle has something recorded in them, to keep the chart compact.
  const recorded = ({ key }: { key: keyof DayEntry }) => days.some((d) => entries.get(d)?.[key] !== undefined);
  const symptomRows = SYMPTOMS.filter(recorded);
  const wellbeingRows = WELLBEING.filter(recorded);
  const scoreRows = [...symptomRows, ...wellbeingRows];
  const rows = [...ROWS, ...scoreRows.map((s) => s.short), 'Notes'];

  // Y domain snapped to 0.1 °C gridlines with a minimum span so small wobbles don't look dramatic.
  const minSpan = 1.0;
  let lo = values.length ? Math.min(...values) : mode === 'absolute' ? 36.2 : -0.5;
  let hi = values.length ? Math.max(...values) : mode === 'absolute' ? 37.0 : 0.5;
  lo = Math.floor((lo - 0.1) * 10) / 10;
  hi = Math.ceil((hi + 0.1) * 10) / 10;
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = Math.floor((mid - minSpan / 2) * 10) / 10;
    hi = Math.ceil((mid + minSpan / 2) * 10) / 10;
  }
  const y = (v: number) => PLOT_PAD + (hi - v) / (hi - lo) * (PLOT_H - 2 * PLOT_PAD);
  const x = (i: number) => GUTTER + i * COL + COL / 2;
  const ticks = Array.from({ length: Math.round((hi - lo) * 10) + 1 }, (_, k) => Math.round((lo + k * 0.1) * 10) / 10);

  const cover = showCoverline ? coverline(points) : null;
  const ovulationIndex = ovulation ? days.indexOf(ovulation.date) : -1;
  const width = GUTTER + days.length * COL + 8;
  const height = PLOT_H + rows.length * ROW_H + 1;
  const rowY = (r: number) => PLOT_H + r * ROW_H;

  // Line segments break across missing days so gaps are visible rather than interpolated.
  const segments: { i: number; value: number }[][] = [];
  let current: { i: number; value: number }[] = [];
  for (const p of points) {
    if (p.value === undefined || p.disturbed) {
      if (current.length) segments.push(current), (current = []);
    } else current.push({ i: p.i, value: p.value });
  }
  if (current.length) segments.push(current);

  const fmtTemp = (v: number) => (mode === 'absolute' ? v.toFixed(2) : (v > 0 ? '+' : '') + v.toFixed(2));
  const hovered = hover !== null ? entries.get(days[hover]) : undefined;

  return (
    <div className="chart-scroll">
      <svg
        className="cycle-chart"
        width={width}
        height={height}
        style={{ maxWidth: width }}
        preserveAspectRatio="xMinYMin meet"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Cycle chart from ${start} to ${end}`}
      >
        {/* Horizontal temperature gridlines; every 0.5 °C is emphasised. */}
        {ticks.map((t) => {
          const major = Math.abs((t * 10) % 5) < 1e-6;
          return (
            <g key={t}>
              <line x1={GUTTER} x2={width - 8} y1={y(t)} y2={y(t)} className={major ? 'grid major' : 'grid'} />
              <text x={GUTTER - 8} y={y(t) + 4} className="axis-label" textAnchor="end">
                {mode === 'absolute' ? t.toFixed(1) : (t > 0 ? '+' : '') + t.toFixed(1)}
              </text>
            </g>
          );
        })}
        <text x={8} y={PLOT_PAD + 4} className="axis-title">
          {mode === 'absolute' ? '°C' : 'Δ °C'}
        </text>

        {/* Vertical day columns, shared by plot and table. Weekend/period shading kept subtle. */}
        {days.map((date, i) => {
          const e = entries.get(date);
          const weekStart = parseISO(date).getUTCDay() === 1;
          return (
            <g key={date}>
              {e?.flow && (
                <rect x={GUTTER + i * COL} y={0} width={COL} height={PLOT_H} className={`period-band flow-${e.flow}`} />
              )}
              <line x1={GUTTER + i * COL} x2={GUTTER + i * COL} y1={0} y2={height} className={weekStart ? 'col-line week' : 'col-line'} />
            </g>
          );
        })}

        {ovulationIndex >= 0 && (
          <g>
            <rect x={GUTTER + ovulationIndex * COL} y={PLOT_H} width={COL} height={height - PLOT_H} className="ovulation-band" />
            <line x1={x(ovulationIndex)} x2={x(ovulationIndex)} y1={PLOT_PAD - 6} y2={PLOT_H} className="ovulation-line" />
            <text
              x={x(ovulationIndex) + (ovulationIndex > days.length - 5 ? -6 : 6)}
              y={PLOT_PAD + 4}
              textAnchor={ovulationIndex > days.length - 5 ? 'end' : 'start'}
              className="ovulation-label"
            >
              Est. ovulation
            </text>
          </g>
        )}

        {cover && (
          <g>
            <line x1={GUTTER} x2={width - 8} y1={y(cover.value)} y2={y(cover.value)} className="coverline" />
            <text x={width - 12} y={y(cover.value) - 5} textAnchor="end" className="coverline-label">
              coverline {fmtTemp(cover.value)}
            </text>
          </g>
        )}

        {segments.map((seg, k) => (
          <polyline key={k} className="temp-line" points={seg.map((p) => `${x(p.i)},${y(p.value)}`).join(' ')} />
        ))}
        {points.map((p) =>
          p.value === undefined ? null : (
            <circle
              key={p.date}
              cx={x(p.i)}
              cy={y(p.value)}
              r={4.5}
              className={p.disturbed ? 'temp-dot disturbed' : 'temp-dot'}
            />
          ),
        )}

        {/* Spreadsheet rows */}
        {rows.map((label, r) => (
          <g key={label}>
            <line x1={0} x2={width - 8} y1={rowY(r)} y2={rowY(r)} className={r === 0 ? 'row-line first' : 'row-line'} />
            <text x={8} y={rowY(r) + 16} className="row-label">{label}</text>
          </g>
        ))}
        <line x1={0} x2={width - 8} y1={height - 1} y2={height - 1} className="row-line" />

        {days.map((date, i) => {
          const e = entries.get(date);
          const cx = x(i);
          const cell = (r: number, text: string | undefined, cls = 'cell') =>
            text ? (
              <text x={cx} y={rowY(r) + 16} textAnchor="middle" className={cls}>{text}</text>
            ) : null;
          const v = valueOf(e);
          return (
            <g key={date}>
              {e?.lh && (
                <rect x={GUTTER + i * COL + 2} y={rowY(3) + 2} width={COL - 4} height={ROW_H - 4} rx={3} className={`lh-cell lh-${e.lh}`} />
              )}
              {e?.flow && (
                <rect x={GUTTER + i * COL + 2} y={rowY(4) + 2} width={COL - 4} height={ROW_H - 4} rx={3} className={`flow-cell flow-${e.flow}`} />
              )}
              {symptomRows.map(({ key }, k) =>
                e?.[key] ? (
                  <rect key={key} x={GUTTER + i * COL + 2} y={rowY(ROWS.length + k) + 2} width={COL - 4} height={ROW_H - 4} rx={3} className={`symptom-cell symptom-${e[key]}`} />
                ) : null,
              )}
              {scoreRows.map(({ key }, k) => (
                <Fragment key={key}>{cell(ROWS.length + k, e?.[key]?.toString(), e?.[key] === 0 ? 'cell faint' : 'cell')}</Fragment>
              ))}
              {cell(0, String(parseISO(date).getUTCDate()))}
              {(i === 0 || parseISO(date).getUTCDate() === 1) && (
                <text x={GUTTER + i * COL + 4} y={12} className="month-label">{monthFmt.format(parseISO(date))}</text>
              )}
              {cell(1, startKnown ? String(i + 1) : undefined, i === 0 && startKnown ? 'cell strong' : 'cell')}
              {cell(2, v === undefined ? undefined : (mode === 'absolute' ? v.toFixed(2) : fmtTemp(v).replace('0.', '.')), 'cell tiny')}
              {cell(3, e?.lh ? LH_LABEL[e.lh] : undefined, e?.lh === 'high' || e?.lh === 'peak' ? 'cell on-strong' : 'cell')}
              {cell(4, e?.flow ? FLOW_LABEL[e.flow] : undefined, e?.flow === 'medium' || e?.flow === 'heavy' ? 'cell on-strong' : 'cell')}
              {cell(5, e?.mucus ? MUCUS_LABEL[e.mucus] : undefined, 'cell small')}
              {cell(rows.length - 1, e?.notes || e?.disturbed ? (e?.disturbed ? '!' : '•') : undefined)}
              {/* Hit target: the whole column, larger than any mark. */}
              <rect
                x={GUTTER + i * COL}
                y={0}
                width={COL}
                height={height}
                className={hover === i ? 'hit hover' : 'hit'}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => onSelectDay(date)}
              >
                <title>{`${date} — click to edit`}</title>
              </rect>
            </g>
          );
        })}
      </svg>

      {hover !== null && (
        <div className="tooltip" style={{ left: Math.min(x(hover) + 16, width - 200), top: 8 }}>
          <strong>
            {formatShort(days[hover])}{startKnown ? ` · cycle day ${hover + 1}` : ''}
          </strong>
          {valueOf(hovered) !== undefined && <div>Temp: {fmtTemp(valueOf(hovered)!)} °C{hovered?.disturbed ? ' (disturbed)' : ''}</div>}
          {hovered?.lh && <div>LH: {hovered.lh}</div>}
          {hovered?.flow && <div>Flow: {hovered.flow}</div>}
          {hovered?.mucus && <div>Mucus: {hovered.mucus}</div>}
          {scoreRows.map(({ key, label }) => hovered?.[key] !== undefined && <div key={key}>{label}: {hovered[key]}</div>)}
          {hovered?.notes && <div className="tooltip-notes">{hovered.notes}</div>}
          {hover === ovulationIndex && ovulation && (
            <div>Estimated ovulation ({ovulation.method === 'lh' ? 'day after LH peak' : 'last low day before the temperature shift'})</div>
          )}
          {!hovered && hover !== ovulationIndex && <div className="muted">Nothing recorded</div>}
        </div>
      )}
    </div>
  );
}

export function ChartLegend({ mode }: { mode: TempMode }) {
  return (
    <div className="legend">
      <span><svg width="22" height="10"><line x1="0" y1="5" x2="22" y2="5" className="temp-line" /><circle cx="11" cy="5" r="4" className="temp-dot" /></svg>
        {mode === 'absolute' ? 'Basal body temperature' : 'Skin temperature deviation (Garmin)'}</span>
      <span><svg width="12" height="12"><circle cx="6" cy="6" r="4" className="temp-dot disturbed" /></svg>Disturbed (excluded from line)</span>
      <span><svg width="22" height="10"><line x1="0" y1="5" x2="22" y2="5" className="coverline" /></svg>Coverline (3 over 6)</span>
      <span><svg width="10" height="14"><line x1="5" y1="0" x2="5" y2="14" className="ovulation-line" /></svg>Estimated ovulation</span>
      <span className="legend-group">LH:
        {LH_RESULTS.map((r) => (
          <span key={r} className={`swatch lh-cell lh-${r}`}>{LH_LABEL[r]}</span>
        ))}
      </span>
      <span className="legend-group">Flow: sp spotting · L light · M medium · H heavy</span>
      <span className="legend-group">Mucus: EW egg white · wat watery · crm creamy · stk sticky</span>
      <span className="legend-group">Symptoms: 0 none
        {(['mild', 'moderate', 'severe'] as const).map((name, i) => (
          <Fragment key={name}><span className={`swatch symptom-${i + 1}`}>{i + 1}</span>{name}</Fragment>
        ))}
      </span>
      <span className="legend-group">Mood, energy, sleep: 1 very low or poor · 3 okay · 5 great</span>
      <span className="legend-group">Notes: • note · ! disturbed</span>
    </div>
  );
}
