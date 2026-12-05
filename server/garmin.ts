import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Garmin Connect Developer Program client (Health API), using OAuth 2.0 with PKCE.
 *
 * Access requires an approved Garmin developer account: https://developer.garmin.com/gc-developer-program/
 * The endpoint URLs and field names below follow Garmin's OAuth2 PKCE and Health API specs as we understand
 * them. Garmin distributes the exact specs to approved partners only, so check them against the
 * PDFs in your developer portal before relying on this in production. They are kept together here
 * so they are easy to adjust.
 */
export const GARMIN = {
  authorizeUrl: 'https://connect.garmin.com/oauth2Confirm',
  tokenUrl: 'https://diauth.garmin.com/di-oauth2-service/oauth/token',
  /** Health API pull endpoint for nightly skin temperature summaries. */
  skinTempUrl: 'https://apis.garmin.com/wellness-api/rest/skinTemp',
  /** Health API pull requests accept at most 24 hours of upload time per call. */
  maxWindowSeconds: 86_400,
};

interface Token {
  access_token: string;
  refresh_token: string;
  /** Epoch ms. */
  expires_at: number;
}

// Single-user, local-first: the token is kept in ./data (git-ignored).
// A multi-user deployment would store it per user, encrypted, in a database.
const TOKEN_FILE = path.resolve('data', 'garmin-token.json');

export const config = () => ({
  clientId: process.env.GARMIN_CLIENT_ID ?? '',
  clientSecret: process.env.GARMIN_CLIENT_SECRET ?? '',
  redirectUri: process.env.GARMIN_REDIRECT_URI ?? 'http://localhost:3001/api/garmin/callback',
});

export const isConfigured = () => !!(config().clientId && config().clientSecret);

// --- PKCE ---------------------------------------------------------------------------------

const pending = new Map<string, { verifier: string; createdAt: number }>();

export function buildAuthorizeUrl(): string {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(16).toString('hex');
  pending.set(state, { verifier, createdAt: Date.now() });
  for (const [k, v] of pending) if (Date.now() - v.createdAt > 10 * 60_000) pending.delete(k);

  const url = new URL(GARMIN.authorizeUrl);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config().clientId,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    redirect_uri: config().redirectUri,
    state,
  }).toString();
  return url.toString();
}

export async function handleCallback(code: string, state: string): Promise<void> {
  const entry = pending.get(state);
  pending.delete(state);
  if (!entry) throw new Error('Unknown or expired OAuth state. Please try connecting again.');
  await requestToken({
    grant_type: 'authorization_code',
    code,
    code_verifier: entry.verifier,
    redirect_uri: config().redirectUri,
  });
}

// --- Tokens -------------------------------------------------------------------------------

async function requestToken(params: Record<string, string>): Promise<Token> {
  const res = await fetch(GARMIN.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: config().clientId, client_secret: config().clientSecret }),
  });
  if (!res.ok) throw new Error(`Garmin token request failed (${res.status}): ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; refresh_token: string; expires_in: number };
  const token: Token = {
    access_token: body.access_token,
    refresh_token: body.refresh_token,
    expires_at: Date.now() + (body.expires_in - 60) * 1000,
  };
  await mkdir(path.dirname(TOKEN_FILE), { recursive: true });
  await writeFile(TOKEN_FILE, JSON.stringify(token), { mode: 0o600 });
  return token;
}

async function readToken(): Promise<Token | null> {
  try {
    return JSON.parse(await readFile(TOKEN_FILE, 'utf8')) as Token;
  } catch {
    return null;
  }
}

export const isConnected = async () => (await readToken()) !== null;
export const disconnect = () => rm(TOKEN_FILE, { force: true });

async function accessToken(): Promise<string> {
  const token = await readToken();
  if (!token) throw new Error('Garmin is not connected.');
  if (Date.now() < token.expires_at) return token.access_token;
  const refreshed = await requestToken({ grant_type: 'refresh_token', refresh_token: token.refresh_token });
  return refreshed.access_token;
}

// --- Data ---------------------------------------------------------------------------------

interface SkinTempSummary {
  calendarDate: string;
  avgDeviationCelsius?: number;
}

/**
 * Nightly skin temperature deviation (°C from the wearer's baseline) for each calendar day in range.
 * Garmin wearables measure wrist skin temperature during sleep and report it relative to a personal
 * baseline. That is a deviation, not an absolute oral or vaginal BBT reading, but it shows the same
 * post-ovulation rise.
 */
export async function fetchSkinTemperature(from: string, to: string): Promise<{ date: string; skinTempDeviation: number }[]> {
  const token = await accessToken();
  const start = Date.parse(`${from}T00:00:00Z`) / 1000;
  // Include the day after `to`: a night's summary is uploaded the following morning.
  const end = Date.parse(`${to}T00:00:00Z`) / 1000 + 2 * 86_400;
  const byDate = new Map<string, number>();

  for (let t = start; t < end; t += GARMIN.maxWindowSeconds) {
    const url = new URL(GARMIN.skinTempUrl);
    url.search = new URLSearchParams({
      uploadStartTimeInSeconds: String(t),
      uploadEndTimeInSeconds: String(Math.min(t + GARMIN.maxWindowSeconds, end)),
    }).toString();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Garmin skin temperature request failed (${res.status}).`);
    for (const s of (await res.json()) as SkinTempSummary[]) {
      if (s.avgDeviationCelsius !== undefined && s.calendarDate >= from && s.calendarDate <= to) {
        byDate.set(s.calendarDate, Math.round(s.avgDeviationCelsius * 100) / 100);
      }
    }
  }
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, skinTempDeviation]) => ({ date, skinTempDeviation }));
}
