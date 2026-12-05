import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

/**
 * Password protection for the whole site (pages and API) using HTTP Basic auth.
 * Browsers, including Safari on iPad, show a sign-in prompt and remember it.
 * Any user name is accepted; only the password is checked.
 *
 * After too many wrong passwords from one address, that address is blocked for a while.
 */
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60_000;

const digest = (s: string) => createHash('sha256').update(s).digest();

export function requirePassword(password: string): RequestHandler {
  const expected = digest(password);
  const failures = new Map<string, { count: number; since: number }>();

  return (req, res, next) => {
    const ip = req.ip ?? 'unknown';
    const now = Date.now();
    const record = failures.get(ip);
    if (record && now - record.since > WINDOW_MS) failures.delete(ip);
    if ((failures.get(ip)?.count ?? 0) >= MAX_FAILURES) {
      res.status(429).send('Too many wrong passwords. Try again in 15 minutes.');
      return;
    }

    const header = req.headers.authorization ?? '';
    if (header.startsWith('Basic ')) {
      const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
      const given = decoded.slice(decoded.indexOf(':') + 1);
      if (timingSafeEqual(digest(given), expected)) {
        failures.delete(ip);
        next();
        return;
      }
      const r = failures.get(ip) ?? { count: 0, since: now };
      failures.set(ip, { count: r.count + 1, since: r.since });
    }
    res.set('WWW-Authenticate', 'Basic realm="Cycle Chart", charset="UTF-8"');
    res.status(401).send('Password required.');
  };
}
