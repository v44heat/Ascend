import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const stateSchema = z.object({
  x: z.int(),
  y: z.int(),
  width: z.int().min(200).max(20_000),
  height: z.int().min(200).max(20_000),
  maximized: z.boolean(),
});
export type WindowState = z.infer<typeof stateSchema>;

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const FILE = 'window-state.json';

export function loadWindowState(dir: string): WindowState | null {
  try {
    const file = join(dir, FILE);
    if (!existsSync(file)) return null;
    const parsed = stateSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveWindowState(dir: string, state: WindowState) {
  try {
    const file = join(dir, FILE);
    const partial = `${file}.part`;
    writeFileSync(partial, JSON.stringify(state), 'utf8');
    renameSync(partial, file);
  } catch (error) {
    // Losing the window position is harmless, so never let it interrupt the application.
    console.error('The window position could not be saved.', error);
  }
}

const overlap = (a: Area, b: Area) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * The saved size and position, kept only if enough of the window would still be on a connected
 * screen (a monitor may have been unplugged). The size is never smaller than the minimum.
 */
export function fitWindowState(
  saved: WindowState | null,
  displays: Area[],
  minimum: { width: number; height: number },
): WindowState | null {
  if (!saved || displays.length === 0) return null;
  const width = Math.max(saved.width, minimum.width);
  const height = Math.max(saved.height, minimum.height);
  const bounds = { x: saved.x, y: saved.y, width, height };
  const visible = Math.max(...displays.map((display) => overlap(bounds, display)));
  // At least a quarter of the window must be visible, or it could not be dragged back.
  if (visible < (width * height) / 4) return null;
  return { ...bounds, maximized: saved.maximized };
}
