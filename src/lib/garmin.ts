import type { DayEntry } from '../types';

// Browser-side client for the Garmin endpoints served by server/index.ts.

export interface GarminStatus {
  configured: boolean;
  connected: boolean;
}

export async function getGarminStatus(): Promise<GarminStatus> {
  try {
    const res = await fetch('/api/garmin/status');
    if (!res.ok) throw new Error();
    return (await res.json()) as GarminStatus;
  } catch {
    return { configured: false, connected: false };
  }
}

export const garminConnectUrl = '/api/garmin/connect';

export async function fetchGarminTemperatures(from: string, to: string): Promise<Partial<DayEntry>[]> {
  const res = await fetch(`/api/garmin/temperature?from=${from}&to=${to}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Garmin sync failed (${res.status})`);
  }
  const { days } = (await res.json()) as { days: { date: string; skinTempDeviation: number }[] };
  return days.map((d) => ({ date: d.date, skinTempDeviation: d.skinTempDeviation }));
}

export async function disconnectGarmin(): Promise<void> {
  await fetch('/api/garmin/disconnect', { method: 'POST' });
}
