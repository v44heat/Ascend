import { z } from 'zod';
import { isDateKey } from './dates';

export const idSchema = z.uuid();
export const dateSchema = z.string().refine(isDateKey, 'Enter a valid date.');
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid time.');
