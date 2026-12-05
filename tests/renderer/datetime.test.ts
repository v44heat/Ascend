import { describe, expect, it } from 'vitest';
import { dayProgress, greeting, timeLeftToday } from '../../src/renderer/src/lib/datetime';

const at = (hours: number, minutes = 0) => new Date(2026, 0, 15, hours, minutes);

describe('local day helpers', () => {
  it('measures progress through the local day', () => {
    expect(dayProgress(at(0))).toBe(0);
    expect(dayProgress(at(12))).toBe(0.5);
  });

  it('describes the time left', () => {
    expect(timeLeftToday(at(23, 15))).toBe('45 min left today');
    expect(timeLeftToday(at(22))).toBe('2 h left today');
    expect(timeLeftToday(at(21, 30))).toBe('2 h 30 min left today');
  });

  it.each([
    [4, 'Good evening'],
    [5, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good evening'],
  ])('greets correctly at %i:00', (hour, expected) => expect(greeting(at(hour))).toBe(expected));
});
