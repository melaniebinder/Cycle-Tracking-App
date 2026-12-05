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
  };
}
