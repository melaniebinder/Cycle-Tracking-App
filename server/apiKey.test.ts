import { describe, expect, it } from 'vitest';
import { describeKey, normalizeKey, redact } from './apiKey.js';

// A made-up key in the same format as real ones.
const KEY = 'GCDC_11111111-2222-3333-4444-555555555555.66666666-7777-8888-9999-000000000000.abcDEF123+/xyz=.1234567890';

describe('normalizeKey', () => {
  it('removes common paste mistakes', () => {
    expect(normalizeKey(`  ${KEY}\n`)).toBe(KEY);
    expect(normalizeKey(`"${KEY}"`)).toBe(KEY);
    expect(normalizeKey(`GARMIN_PERSONAL_API_KEY=${KEY}`)).toBe(KEY);
    expect(normalizeKey(`ApiKey ${KEY}`)).toBe(KEY);
    expect(normalizeKey(KEY.slice(0, 60) + ' ' + KEY.slice(60))).toBe(KEY);
  });
});

describe('describeKey', () => {
  it('accepts the expected format', () => {
    expect(describeKey(KEY).looksRight).toBe(true);
  });
  it('flags an incomplete paste', () => {
    const d = describeKey(KEY.split('.').slice(0, 3).join('.'));
    expect(d).toMatchObject({ parts: 3, lastPartIsNumber: false, looksRight: false });
  });
});

describe('redact', () => {
  it('removes keys and IDs', () => {
    expect(redact(`Key with ID 66666666-7777-8888-9999-000000000000 bad, sent ${KEY}`)).toBe('Key with ID <id> bad, sent <key>');
  });
});
