import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import * as garmin from './garmin.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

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

// In production, serve the built front end from the same origin.
const dist = path.resolve('dist');
if (process.env.NODE_ENV === 'production' && existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT} (Garmin ${garmin.isConfigured() ? 'configured' : 'not configured'})`);
});
