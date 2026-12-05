import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findSkinTempDeviation } from './skinTemp.js';

/**
 * Garmin Connect Personal API client.
 *
 * You create a Personal API key in Garmin Connect (Settings → Personal API key,
 * https://connect.garmin.com/app/settings/personalApiToken). The key is exchanged for a bearer
 * token (valid up to 24 hours), which is sent on data requests. Endpoints follow Garmin's official
 * client: https://github.com/garmin/connect-personal-api-python
 */
const BASE_URL = (process.env.GARMIN_PERSONAL_API_BASE_URL ?? 'https://personal.connectapi.garmin.com').replace(/\/$/, '');
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
/** Same default key file as Garmin's `gc-personal` command-line tool. */
const KEY_FILE = path.join(os.homedir(), '.config', 'garmin', 'connect-personal-api-key');

function apiKey(): string | null {
  const fromEnv = process.env.GARMIN_PERSONAL_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  try {
    return readFileSync(KEY_FILE, 'utf8').trim() || null;
  } catch {
    return null;
  }
}

export const isConfigured = () => apiKey() !== null;

// --- Token ---------------------------------------------------------------------------------

let cached: { token: string; expiresAt: number; key: string } | null = null;

function jwtExpiry(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { exp: number };
    return payload.exp * 1000;
  } catch {
    throw new Error('Garmin returned an unexpected token.');
  }
}

async function bearerToken(forceRefresh = false): Promise<string> {
  const key = apiKey();
  if (!key) throw new Error('No Garmin Personal API key configured.');
  // Reuse the token unless it expires within the hour (or the key changed).
  if (!forceRefresh && cached && cached.key === key && cached.expiresAt - Date.now() > 3_600_000) return cached.token;

  const res = await fetch(BASE_URL + TOKEN_PATH, {
    method: 'POST',
    headers: { Accept: '*/*', Authorization: `ApiKey ${key}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('Garmin rejected the Personal API key. It may be expired or deleted; create a new one in Garmin Connect.');
  }
  if (!res.ok) throw new Error(`Garmin token request failed (${res.status}).`);
  const token = (await res.text()).trim();
  cached = { token, expiresAt: jwtExpiry(token), key };
  return token;
}

export async function garminGet(apiPath: string, params?: Record<string, string>): Promise<unknown> {
  const url = new URL(BASE_URL + apiPath);
  if (params) url.search = new URLSearchParams(params).toString();
  const send = async (token: string) =>
    fetch(url, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });

  let res = await send(await bearerToken());
  if (res.status === 401) res = await send(await bearerToken(true)); // token revoked early: get a new one once
  if (res.status === 429) throw new Error('Garmin is rate-limiting requests. Try again in a few minutes.');
  if (!res.ok) throw new Error(`Garmin request failed (${res.status}) for ${apiPath}.`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// --- Data ----------------------------------------------------------------------------------

export const dailySleep = (date: string) => garminGet('/sleep-service/sleep/dailySleep', { date });
export const menstrualSummary = (date: string) => garminGet(`/periodichealth-service/menstrualcycle/summary/${date}`);
export const menstrualDayView = (date: string, today: string) =>
  garminGet(`/periodichealth-service/menstrualcycle/dayview/${date}`, { todayDate: today });

/**
 * Nightly skin temperature deviation (°C from your personal baseline) for each date in range.
 * A date's value is the night that ended that morning, like a thermometer BBT taken on waking.
 */
export async function fetchSkinTemperature(dates: string[]): Promise<{
  days: { date: string; skinTempDeviation: number }[];
  fields: string[];
  failed: string[];
}> {
  const days: { date: string; skinTempDeviation: number }[] = [];
  const fields = new Set<string>();
  const failed: string[] = [];
  const queue = [...dates];

  // A few requests at a time, to be gentle with Garmin's rate limits.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let date = queue.shift(); date; date = queue.shift()) {
        try {
          const found = findSkinTempDeviation(await dailySleep(date));
          if (found) {
            days.push({ date, skinTempDeviation: found.value });
            fields.add(found.path.replace(/\[\d+\]/g, '[]'));
          }
        } catch (err) {
          if ((err as Error).message.includes('rejected') || (err as Error).message.includes('rate-limiting')) throw err;
          failed.push(date);
        }
      }
    }),
  );
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { days, fields: [...fields], failed: failed.sort() };
}
