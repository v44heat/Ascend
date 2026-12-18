import { z } from 'zod';
import { dateSchema, idSchema, timeSchema } from './fields';

/** Planned work time: when a person intends to work on a task, as opposed to when it is due. */
export const BLOCK_LIMITS = {
  minMinutes: 15,
  maxMinutes: 720,
  defaultMinutes: 60,
  step: 15,
} as const;
const MINUTES_PER_DAY = 24 * 60;

export const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return hours * 60 + minutes;
};

export const fromMinutes = (total: number): string =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

/** Why a block cannot be kept, or null if it can. A block never runs past midnight. */
export function blockProblem(start: string, minutes: number): string | null {
  if (toMinutes(start) + minutes > MINUTES_PER_DAY) {
    return 'A planned block cannot run past midnight. Choose an earlier start or a shorter time.';
  }
  return null;
}

export const blockInputSchema = z
  .strictObject({
    taskId: idSchema,
    date: dateSchema,
    start: timeSchema,
    minutes: z
      .int()
      .min(BLOCK_LIMITS.minMinutes, `Plan at least ${BLOCK_LIMITS.minMinutes} minutes.`)
      .max(BLOCK_LIMITS.maxMinutes, 'Plan 12 hours or less.'),
  })
  .superRefine((block, context) => {
    const problem = blockProblem(block.start, block.minutes);
    if (problem) context.addIssue({ code: 'custom', path: ['minutes'], message: problem });
  });
export type BlockInput = z.infer<typeof blockInputSchema>;

export interface TaskBlock {
  taskId: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Local HH:MM. */
  start: string;
  minutes: number;
  updatedAt: string;
}

/** The time a block ends at, as HH:MM ("24:00" for a block that ends at midnight). */
export function blockEnd(block: Pick<TaskBlock, 'start' | 'minutes'>): string {
  const end = toMinutes(block.start) + block.minutes;
  return end === MINUTES_PER_DAY ? '24:00' : fromMinutes(end);
}

/** "1 h", "45 min", "1 h 30 min". */
export function describeMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const overlaps = (a: TaskBlock, b: TaskBlock) =>
  a.date === b.date &&
  toMinutes(a.start) < toMinutes(blockEnd(b)) &&
  toMinutes(b.start) < toMinutes(blockEnd(a));
