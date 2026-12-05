import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import * as garmin from './garmin.js';
import { requirePassword } from './auth.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const isProduction = process.env.NODE_ENV === 'production';
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Render (and most hosts) sit behind a proxy: trust it so req.ip is the visitor's address.
app.set('trust proxy', 1);

// Unauthenticated health check for the host.
app.get('/healthz', (_req, res) => {
  res.send('ok');
});

// Password-protect everything else. A deployed site refuses to start without a password,
// because the API would otherwise hand your Garmin data to anyone with the address.
const password = process.env.APP_PASSWORD ?? '';
if (password) {
  app.use(requirePassword(password));
} else if (isProduction) {
  console.error('APP_PASSWORD is not set. Refusing to start without a password in production.');
  process.exit(1);
}

app.get('/api/garmin/status', (_req, res) => {
  // With a Personal API key there is no separate "connect" step: configured means ready.
  res.json({ configured: garmin.isConfigured(), connected: garmin.isConfigured() });
});

app.get('/api/garmin/temperature', async (req, res) => {
  const { from, to } = req.query;
  if (!isDate(from) || !isDate(to) || from > to) {
    res.status(400).json({ error: 'Pass from and to as YYYY-MM-DD.' });
    return;
  }
  const dates: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  if (dates.length > 366) {
    res.status(400).json({ error: 'Ask for at most one year at a time.' });
    return;
  }
  try {
    res.json(await garmin.fetchSkinTemperature(dates));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: (err as Error).message });
  }
});

app.get('/api/garmin/inspect', async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const date = isDate(req.query.date) ? req.query.date : yesterday;
  if (!garmin.isConfigured()) {
    res.status(400).json({ error: 'No Garmin Personal API key configured.' });
    return;
  }
  res.json(await garmin.inspect(date, today));
});

// In production, serve the built front end from the same origin.
const dist = path.resolve('dist');
if (isProduction && existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(
    `Listening on port ${PORT} (Garmin ${garmin.isConfigured() ? 'configured' : 'not configured'}, password ${password ? 'on' : 'off'})`,
  );
});
