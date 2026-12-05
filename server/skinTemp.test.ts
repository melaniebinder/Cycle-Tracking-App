import { describe, expect, it } from 'vitest';
import { describeShape, findSkinTempDeviation } from './skinTemp.js';

// Field names here are examples, not confirmed Garmin names: the search must work for any similar naming.
describe('findSkinTempDeviation', () => {
  it('prefers an average in Celsius over per-minute readings and Fahrenheit', () => {
    const sleep = {
      dailySleepDTO: { calendarDate: '2026-11-20', avgSkinTempDeviationC: -0.23, avgSkinTempDeviationF: -0.41 },
      skinTempReadings: [{ skinTempDeviationC: 0.9 }, { skinTempDeviationC: -1.1 }],
    };
    expect(findSkinTempDeviation(sleep)).toEqual({ path: 'dailySleepDTO.avgSkinTempDeviationC', value: -0.23 });
  });

  it('ignores absolute temperatures and unrelated fields', () => {
    expect(findSkinTempDeviation({ dailySleepDTO: { skinTempC: 33.1, avgHeartRate: 55 } })).toBeNull();
    expect(findSkinTempDeviation({ dailySleepDTO: { sleepTimeSeconds: 27000 } })).toBeNull();
    expect(findSkinTempDeviation(null)).toBeNull();
  });
});

describe('describeShape', () => {
  it('keeps field names and types but no values', () => {
    expect(describeShape({ a: 36.5, b: 'x', c: [{ d: true }], e: null })).toEqual({
      a: 'number', b: 'string', c: [{ d: 'boolean' }, '…1 items'], e: 'null',
    });
  });
});
