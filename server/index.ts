import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import * as garmin from './garmin.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const APP_URL = process.env.APP_URL ?? 'http://localhost:5173';
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

app.get('/api/garmin/status', async (_req, res) => {
  res.json({ configured: garmin.isConfigured(), connected: garmin.isConfigured() && (await garmin.isConnected()) });
});

app.get('/api/garmin/connect', (_req, res) => {
  if (!garmin.isConfigured()) {
    res.status(501).json({ error: 'Garmin credentials are not configured on the server.' });
    return;
  }
  res.redirect(garmin.buildAuthorizeUrl());
});

app.get('/api/garmin/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error || typeof code !== 'string' || typeof state !== 'string') {
    res.redirect(`${APP_URL}/?garmin=denied`);
    return;
  }
  try {
    await garmin.handleCallback(code, state);
    res.redirect(`${APP_URL}/?garmin=connected`);
  } catch (err) {
    console.error(err);
    res.redirect(`${APP_URL}/?garmin=error`);
  }
});

app.post('/api/garmin/disconnect', async (_req, res) => {
  await garmin.disconnect();
  res.json({ ok: true });
});

app.get('/api/garmin/temperature', async (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to) || from > to) {
    res.status(400).json({ error: 'Pass from and to as YYYY-MM-DD.' });
    return;
  }
  try {
    res.json({ days: await garmin.fetchSkinTemperature(from, to) });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: (err as Error).message });
  }
});

// In production, serve the built front end from the same origin.
const dist = path.resolve('dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT} (Garmin ${garmin.isConfigured() ? 'configured' : 'not configured'})`);
});
