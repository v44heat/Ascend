import { describe, expect, it } from 'vitest';
import {
  analyticsRangeSchema,
  byMonth,
  byWeek,
  onTimeRate,
  type DailyPoint,
} from '../../src/shared/analytics';

const point = (date: string, completed: number, onTime = 0, created = 0): DailyPoint => ({
  date,
  completed,
  onTime,
  created,
});

describe('aggregation', () => {
  // 2026-03-01 is a Sunday, so it belongs to the week that began on Monday 23 February.
  const daily = [
    point('2026-02-28', 1, 1, 2),
    point('2026-03-01', 2, 1, 0),
    point('2026-03-02', 4, 3, 1),
    point('2026-03-08', 1, 0, 0),
    point('2026-03-09', 5, 5, 3),
  ];

  it('groups days into weeks that start on Monday', () => {
    expect(byWeek(daily)).toEqual([
      { key: '2026-02-23', completed: 3, onTime: 2, created: 2 },
      { key: '2026-03-02', completed: 5, onTime: 3, created: 1 },
      { key: '2026-03-09', completed: 5, onTime: 5, created: 3 },
    ]);
  });

  it('groups days into calendar months', () => {
    expect(byMonth(daily)).toEqual([
      { key: '2026-02', completed: 1, onTime: 1, created: 2 },
      { key: '2026-03', completed: 12, onTime: 9, created: 4 },
    ]);
  });

  it('handles an empty history', () => {
    expect(byWeek([])).toEqual([]);
    expect(byMonth([])).toEqual([]);
  });
});

describe('on-time rate', () => {
  it('ignores tasks that had no due date', () => {
    expect(onTimeRate({ completed: 5, onTime: 3, undated: 1 })).toBe(75);
    expect(onTimeRate({ completed: 3, onTime: 0, undated: 3 })).toBeNull();
    expect(onTimeRate({ completed: 0, onTime: 0, undated: 0 })).toBeNull();
  });
});

describe('range input', () => {
  const ok = (value: unknown) => analyticsRangeSchema.safeParse(value).success;
  it('accepts a range, or the first record as the start', () => {
    expect(ok({ from: '2026-03-01', to: '2026-03-08' })).toBe(true);
    expect(ok({ from: '2026-03-08', to: '2026-03-08' })).toBe(true);
    expect(ok({ from: null, to: '2026-03-08' })).toBe(true);
  });
  it('rejects a backwards, oversized, malformed or padded range', () => {
    expect(ok({ from: '2026-03-09', to: '2026-03-08' })).toBe(false);
    expect(ok({ from: '2010-01-01', to: '2026-03-08' })).toBe(false);
    expect(ok({ from: '2026-02-30', to: '2026-03-08' })).toBe(false);
    expect(ok({ from: '2026-03-01', to: '2026-03-08', extra: 1 })).toBe(false);
    expect(ok({ from: '2026-03-01' })).toBe(false);
  });
});
