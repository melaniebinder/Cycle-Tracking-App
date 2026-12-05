/**
 * Show what Garmin returns for one date, without printing any of your values:
 * only field names and types, plus which field the app reads skin temperature from.
 *
 *   npm run garmin:inspect                 # yesterday
 *   npm run garmin:inspect -- 2026-11-20
 *
 * The output is safe to share for mapping new fields; it contains no health data.
 */
import 'dotenv/config';
import * as garmin from './garmin.js';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const date = process.argv[2] ?? yesterday;
const today = new Date().toISOString().slice(0, 10);

if (!garmin.isConfigured()) {
  console.error('No Garmin Personal API key found. Put GARMIN_PERSONAL_API_KEY in .env (see README).');
  process.exit(1);
}

console.log(JSON.stringify(await garmin.inspect(date, today), null, 2));
