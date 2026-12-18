import { describe, expect, it } from 'vitest';
import {
  blockEnd,
  blockInputSchema,
  blockProblem,
  describeMinutes,
  fromMinutes,
  overlaps,
  toMinutes,
  type TaskBlock,
} from '../../src/shared/blocks';

const block = (overrides: Partial<TaskBlock> = {}): TaskBlock => ({
  taskId: 't1',
  date: '2026-12-17',
  start: '09:00',
  minutes: 60,
  updatedAt: '',
  ...overrides,
});

describe('planned time', () => {
  it('converts between clock times and minutes', () => {
    expect(toMinutes('09:30')).toBe(570);
    expect(fromMinutes(570)).toBe('09:30');
    expect(fromMinutes(0)).toBe('00:00');
  });

  it('works out where a block ends, including at midnight', () => {
    expect(blockEnd(block({ start: '09:00', minutes: 90 }))).toBe('10:30');
    expect(blockEnd(block({ start: '23:00', minutes: 60 }))).toBe('24:00');
  });

  it('refuses a block that runs past midnight', () => {
    expect(blockProblem('23:30', 60)).toMatch(/midnight/);
    expect(blockProblem('23:00', 60)).toBeNull();
  });

  it('describes lengths in plain words', () => {
    expect(describeMinutes(45)).toBe('45 min');
    expect(describeMinutes(60)).toBe('1 h');
    expect(describeMinutes(90)).toBe('1 h 30 min');
  });

  it('detects overlap only on the same day and not for blocks that touch', () => {
    expect(overlaps(block(), block({ taskId: 't2', start: '09:30' }))).toBe(true);
    expect(overlaps(block(), block({ taskId: 't2', start: '10:00' }))).toBe(false);
    expect(overlaps(block(), block({ taskId: 't2', date: '2026-12-18' }))).toBe(false);
  });

  it('validates input strictly', () => {
    const ok = {
      taskId: '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b',
      date: '2026-12-17',
      start: '09:00',
      minutes: 60,
    };
    expect(blockInputSchema.safeParse(ok).success).toBe(true);
    expect(blockInputSchema.safeParse({ ...ok, minutes: 10 }).success).toBe(false);
    expect(blockInputSchema.safeParse({ ...ok, minutes: 721 }).success).toBe(false);
    expect(blockInputSchema.safeParse({ ...ok, minutes: 7.5 }).success).toBe(false);
    expect(blockInputSchema.safeParse({ ...ok, start: '23:30', minutes: 60 }).success).toBe(false);
    expect(blockInputSchema.safeParse({ ...ok, extra: 1 }).success).toBe(false);
  });
});
