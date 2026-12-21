import type { Cycle, DayEntry, Flow, ISODate } from '../types';
import { cycleOvulation, type NextPeriodEstimate } from '../lib/cycles';
import { addDays, daysBetween, formatLong, formatShort } from '../lib/dates';

interface Props {
  cycles: Cycle[];
  entries: Map<ISODate, DayEntry>;
  next: NextPeriodEstimate | null;
  /** Open one cycle in the single-cycle chart. */
  onOpenCycle: (cycle: Cycle) => void;
}

const FLOW_LABEL: Record<Flow, string> = { spotting: 'S', light: 'L', medium: 'M', heavy: 'H' };
const MIN_DAYS = 35;

/**
 * Every cycle on its own row, lined up by cycle day, so the timing of bleeding, the LH peak
 * and ovulation can be compared from one cycle to the next.
 */
export function AllCycles({ cycles, entries, next, onOpenCycle }: Props) {
  const rows = cycles
    .filter((c) => c.index > 0)
    .map((cycle) => ({
      cycle,
      length: daysBetween(cycle.start, cycle.end) + 1,
      ovulation: cycleOvulation(cycle, entries),
    }));
  if (rows.length === 0) {
    return (
      <p className="hint">
        Mark the first day of each period as <strong>Cycle day 1</strong> to compare your cycles here.
      </p>
    );
  }
  const width = Math.max(MIN_DAYS, ...rows.map((r) => r.length));
  const days = Array.from({ length: width }, (_, i) => i + 1);

  return (
    <>
      <p className="next-period">
        {next
          ? `Average cycle ${next.average} days over ${next.count} completed cycle${next.count === 1 ? '' : 's'} · next period expected around ${formatLong(next.date)}`
          : 'Log one full cycle to see your average length and when your next period is likely.'}
      </p>
      <div className="all-cycles-scroll">
        <table className="all-cycles">
          <thead>
            <tr>
              <th className="sticky">Cycle</th>
              <th>Start</th>
              <th>Days</th>
              {days.map((d) => (
                <th key={d} className={`day${d % 7 === 0 ? ' week' : ''}`}>{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ cycle, length, ovulation }) => {
              const ovDay = ovulation ? daysBetween(cycle.start, ovulation.date) + 1 : null;
              return (
                <tr key={cycle.start}>
                  <th className="sticky">
                    <button className="link" onClick={() => onOpenCycle(cycle)} title="Open this cycle's chart">
                      {cycle.index}
                    </button>
                  </th>
                  <td className="start">{formatShort(cycle.start)}</td>
                  <td
                    className={`len${cycle.complete ? '' : ' current'}`}
                    title={cycle.complete ? `${length} days` : `${length} days so far`}
                  >
                    {length}
                  </td>
                  {days.map((d) => {
                    if (d > length) return <td key={d} className={`day empty${d % 7 === 0 ? ' week' : ''}`} />;
                    const date = addDays(cycle.start, d - 1);
                    const e = entries.get(date);
                    let label = '';
                    let cls = '';
                    if (e?.flow) {
                      label = FLOW_LABEL[e.flow];
                      cls = `flow-${e.flow}`;
                    } else if (d === ovDay) {
                      label = 'O';
                      cls = 'ovulation';
                    } else if (e?.lh === 'peak') {
                      label = 'P';
                      cls = 'lh-peak-soft';
                    } else if (e?.mucus === 'eggwhite') {
                      label = 'EW';
                      cls = 'eggwhite';
                    }
                    if (!cls && ovDay !== null && d > ovDay) cls = 'luteal';
                    const title = [
                      `${formatLong(date)} · cycle day ${d}`,
                      e?.flow && `flow: ${e.flow}`,
                      d === ovDay && `estimated ovulation (${ovulation?.method === 'lh' ? 'LH' : 'temperature'})`,
                      e?.lh && `LH: ${e.lh}`,
                      e?.mucus && `mucus: ${e.mucus === 'eggwhite' ? 'egg white' : e.mucus}`,
                      e?.notes,
                    ]
                      .filter(Boolean)
                      .join('\n');
                    return (
                      <td key={d} className={`day in${d % 7 === 0 ? ' week' : ''} ${cls}`} title={title}>
                        {label}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="legend">
        <span><span className="swatch flow-cell-bg flow-heavy">H</span><span className="swatch flow-cell-bg flow-medium">M</span><span className="swatch flow-cell-bg flow-light">L</span><span className="swatch flow-cell-bg flow-spotting">S</span> Period flow</span>
        <span><span className="swatch lh-peak-soft">P</span> LH peak</span>
        <span><span className="swatch ovulation">O</span> Estimated ovulation</span>
        <span><span className="swatch eggwhite">EW</span> Egg-white mucus</span>
        <span><span className="swatch luteal">&nbsp;</span> After ovulation</span>
        <span>Days in italics: the current cycle so far. Tap a cycle number to open its chart.</span>
      </div>
    </>
  );
}
