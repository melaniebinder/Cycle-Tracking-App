import type { DayEntry } from '../types';

// Browser-side client for the Garmin endpoints served by server/index.ts.

export async function isGarminConfigured(): Promise<boolean> {
  try {
    const res = await fetch('/api/garmin/status');
    if (!res.ok) return false;
    return ((await res.json()) as { configured: boolean }).configured;
  } catch {
    return false;
  }
}

export interface GarminSync {
  entries: Partial<DayEntry>[];
  /** Garmin field(s) the skin temperature was read from. */
  fields: string[];
  /** Dates whose request failed. */
  failed: string[];
  error?: string;
}

export async function fetchGarminTemperatures(from: string, to: string): Promise<GarminSync> {
  const res = await fetch(`/api/garmin/temperature?from=${from}&to=${to}`);
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    days?: { date: string; skinTempDeviation: number }[];
    fields?: string[];
    failed?: string[];
  };
  if (!res.ok) throw new Error(body.error ?? `Garmin sync failed (${res.status})`);
  return {
    entries: (body.days ?? []).map((d) => ({ date: d.date, skinTempDeviation: d.skinTempDeviation })),
    fields: body.fields ?? [],
    failed: body.failed ?? [],
    error: body.error,
  };
}

/** Field names and types (no values) Garmin returns for one date, as text to copy and share. */
export async function fetchGarminDetails(date?: string): Promise<string> {
  const res = await fetch(`/api/garmin/inspect${date ? `?date=${date}` : ''}`);
  const text = await res.text();
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return `HTTP ${res.status}: ${text.slice(0, 300)}`;
  }
}
