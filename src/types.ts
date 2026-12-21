/** ISO calendar date, `YYYY-MM-DD`. */
export type ISODate = string;

export type Flow = 'spotting' | 'light' | 'medium' | 'heavy';
export type Mucus = 'dry' | 'sticky' | 'creamy' | 'watery' | 'eggwhite';
/** Qualitative LH test result, ordered from lowest to highest. */
export type LHResult = 'negative' | 'low' | 'high' | 'peak';

export const FLOWS: Flow[] = ['spotting', 'light', 'medium', 'heavy'];
export const MUCUS_TYPES: Mucus[] = ['dry', 'sticky', 'creamy', 'watery', 'eggwhite'];
export const LH_RESULTS: LHResult[] = ['negative', 'low', 'high', 'peak'];

/** Symptom severity: 0 none, 1 mild, 2 moderate, 3 severe. 0 is recorded; undefined means not recorded. */
export type Severity = 0 | 1 | 2 | 3;
/** Rating for mood, energy and sleep quality: 1 very low or poor, 3 okay, 5 great. */
export type Rating = 1 | 2 | 3 | 4 | 5;

export const SEVERITIES: Severity[] = [0, 1, 2, 3];
export const RATINGS: Rating[] = [1, 2, 3, 4, 5];

/** The same symptoms and scales as the spreadsheet template. `short` fits the chart's label column. */
export const SYMPTOMS = [
  { key: 'cramps', label: 'Cramps', short: 'Cramps' },
  { key: 'headache', label: 'Headache', short: 'Headache' },
  { key: 'bloating', label: 'Bloating', short: 'Bloating' },
  { key: 'breastTenderness', label: 'Breast tenderness', short: 'Breast tend.' },
  { key: 'acne', label: 'Acne', short: 'Acne' },
  { key: 'fatigue', label: 'Fatigue', short: 'Fatigue' },
] as const;
export const WELLBEING = [
  { key: 'mood', label: 'Mood', short: 'Mood' },
  { key: 'energy', label: 'Energy', short: 'Energy' },
  { key: 'sleepQuality', label: 'Sleep quality', short: 'Sleep quality' },
] as const;

export type SymptomKey = (typeof SYMPTOMS)[number]['key'];
export type WellbeingKey = (typeof WELLBEING)[number]['key'];

/** Everything recorded for one calendar day. All fields except `date` are optional. */
export interface DayEntry extends Partial<Record<SymptomKey, Severity>>, Partial<Record<WellbeingKey, Rating>> {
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
