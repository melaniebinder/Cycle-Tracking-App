import { readFileSync } from 'node:fs';
import { EnvHttpProxyAgent, request } from 'undici';
import os from 'node:os';
import path from 'node:path';
import { describeShape, findSkinTempDeviation } from './skinTemp.js';
import { describeKey, normalizeKey, redact } from './apiKey.js';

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
  const fromEnv = normalizeKey(process.env.GARMIN_PERSONAL_API_KEY ?? '');
  if (fromEnv) return fromEnv;
  try {
    return normalizeKey(readFileSync(KEY_FILE, 'utf8')) || null;
  } catch {
    return null;
  }
}

// Plain HTTP requests (undici.request rather than fetch), so Garmin sees only the headers we set,
// without fetch's browser-style extras. Honours HTTPS_PROXY when one is configured.
const dispatcher = process.env.HTTPS_PROXY || process.env.https_proxy ? new EnvHttpProxyAgent() : undefined;
const USER_AGENT = 'cycle-chart/0.1 (personal use)';

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  text: string;
}

async function send(method: 'GET' | 'POST', url: string, headers: Record<string, string>): Promise<Reply> {
  const res = await request(url, {
    method,
    dispatcher,
    headers: { 'User-Agent': USER_AGENT, 'Accept-Encoding': 'identity', ...headers, ...(method === 'POST' ? { 'Content-Length': '0' } : {}) },
  });
  return { status: res.statusCode, headers: res.headers, text: await res.body.text() };
}

/**
 * Excerpt of an error response, with anything key- or ID-like removed. Error bodies carry no health
 * data. When the body is empty, a few response headers show what answered (e.g. a firewall).
 */
function errorDetail(reply: Reply): string {
  const text = redact(reply.text.replace(/\s+/g, ' ').trim()).slice(0, 200);
  if (text) return `: ${text}`;
  const pick = ['server', 'content-type', 'via', 'x-cache', 'cf-ray', 'x-amzn-errortype', 'x-request-id', 'akamai-grn']
    .filter((h) => reply.headers[h] !== undefined)
    .map((h) => `${h}=${redact(String(reply.headers[h])).slice(0, 60)}`);
  return pick.length ? ` (empty response; ${pick.join(', ')})` : ' (empty response).';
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

  const ask = () => send('POST', BASE_URL + TOKEN_PATH, { Accept: '*/*', Authorization: `ApiKey ${key}` });
  let res = await ask();
  if (res.status >= 500) {
    await new Promise((r) => setTimeout(r, 1500)); // one retry on a server error
    res = await ask();
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    throw new Error(
      `Garmin rejected the Personal API key (${res.status}). It may be expired or deleted; create a new one in Garmin Connect${errorDetail(res)}`,
    );
  }
  if (res.status !== 200) throw new Error(`Garmin token request failed (${res.status})${errorDetail(res)}`);
  const token = res.text.trim();
  cached = { token, expiresAt: jwtExpiry(token), key };
  return token;
}

export async function garminGet(apiPath: string, params?: Record<string, string>): Promise<unknown> {
  const url = new URL(BASE_URL + apiPath);
  if (params) url.search = new URLSearchParams(params).toString();
  const get = async (token: string) => send('GET', url.toString(), { Accept: 'application/json', Authorization: `Bearer ${token}` });

  let res = await get(await bearerToken());
  if (res.status === 401) res = await get(await bearerToken(true)); // token revoked early: get a new one once
  if (res.status === 429) throw new Error('Garmin is rate-limiting requests. Try again in a few minutes.');
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Garmin request failed (${res.status}) for ${apiPath}${errorDetail(res)}`);
  }
  return res.text ? JSON.parse(res.text) : null;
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
  /** The first error message, when some nights failed. */
  error?: string;
}> {
  const days: { date: string; skinTempDeviation: number }[] = [];
  const fields = new Set<string>();
  const failed: string[] = [];
  let error: string | undefined;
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
          error ??= (err as Error).message;
        }
      }
    }),
  );
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { days, fields: [...fields], failed: failed.sort(), error };
}

/**
 * What Garmin returns for one date: for each endpoint, the skin temperature field found (sleep only),
 * the response's field names and types (no values), or the error. Safe to share.
 */
export async function inspect(date: string, today: string) {
  const sections: [string, () => Promise<unknown>][] = [
    ['userprofile/settings', () => garminGet('/userprofile-service/userprofile/settings')],
    ['dailySleep', () => dailySleep(date)],
    ['menstrualcycle/summary', () => menstrualSummary(date)],
    ['menstrualcycle/dayview', () => menstrualDayView(date, today)],
  ];
  const out: { endpoint: string; ok: boolean; skinTempField?: string | null; shape?: unknown; error?: string }[] = [];
  for (const [endpoint, load] of sections) {
    try {
      const data = await load();
      out.push({
        endpoint,
        ok: true,
        ...(endpoint === 'dailySleep' ? { skinTempField: findSkinTempDeviation(data)?.path ?? null } : {}),
        // Profile settings are only a connection check; their fields aren't needed.
        ...(endpoint === 'userprofile/settings' ? {} : { shape: describeShape(data) }),
      });
    } catch (err) {
      out.push({ endpoint, ok: false, error: (err as Error).message });
    }
  }
  const key = apiKey();
  return { date, key: key ? describeKey(key) : null, results: out };
}
