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
import { describeShape, findSkinTempDeviation } from './skinTemp.js';

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const date = process.argv[2] ?? yesterday;
const today = new Date().toISOString().slice(0, 10);

if (!garmin.isConfigured()) {
  console.error('No Garmin Personal API key found. Put GARMIN_PERSONAL_API_KEY in .env (see README).');
  process.exit(1);
}

const sections: [string, () => Promise<unknown>][] = [
  ['dailySleep', () => garmin.dailySleep(date)],
  ['menstrualcycle/summary', () => garmin.menstrualSummary(date)],
  ['menstrualcycle/dayview', () => garmin.menstrualDayView(date, today)],
];

for (const [name, load] of sections) {
  console.log(`\n=== ${name} (${date}) ===`);
  try {
    const data = await load();
    if (name === 'dailySleep') {
      const found = findSkinTempDeviation(data);
      console.log(found ? `Skin temperature field: ${found.path}` : 'Skin temperature field: not found');
    }
    console.log(JSON.stringify(describeShape(data), null, 2));
  } catch (err) {
    console.log(`Error: ${(err as Error).message}`);
  }
}
