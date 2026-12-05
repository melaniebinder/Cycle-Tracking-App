/** ISO calendar date, `YYYY-MM-DD`. */
export type ISODate = string;

export type Flow = 'spotting' | 'light' | 'medium' | 'heavy';
export type Mucus = 'dry' | 'sticky' | 'creamy' | 'watery' | 'eggwhite';
/** Qualitative LH test result, ordered from lowest to highest. */
export type LHResult = 'negative' | 'low' | 'high' | 'peak';

export const FLOWS: Flow[] = ['spotting', 'light', 'medium', 'heavy'];
export const MUCUS_TYPES: Mucus[] = ['dry', 'sticky', 'creamy', 'watery', 'eggwhite'];
export const LH_RESULTS: LHResult[] = ['negative', 'low', 'high', 'peak'];

/** Everything recorded for one calendar day. All fields except `date` are optional. */
export interface DayEntry {
  date: ISODate;
  /** Absolute basal body temperature in °C (e.g. oral/vaginal thermometer, wearable that reports absolute values). */
  temperature?: number;
  /** Nightly skin-temperature deviation from personal baseline in °C, as reported by Garmin. */
  skinTempDeviation?: number;
  lh?: LHResult;
  flow?: Flow;
  /** Marked by the user as cycle day 1 (first day of the period). */
  cycleStart?: boolean;
  mucus?: Mucus;
  /** Temperature may be unreliable (illness, alcohol, late night, travel…). */
  disturbed?: boolean;
  notes?: string;
}

export interface Cycle {
  /** 1-based index in chronological order. Cycle 0 holds any data recorded before the first period. */
  index: number;
  start: ISODate;
  /** Inclusive end date: the day before the next period, or the last recorded day for the current cycle. */
  end: ISODate;
  /** True when a following period has been recorded, so the length is final. */
  complete: boolean;
}
