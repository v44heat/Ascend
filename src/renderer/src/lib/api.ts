import type { IpcResult } from '../../../shared/ipc';

/** Unwraps an IPC result, turning a reported failure into a thrown Error. */
export async function unwrap<T>(request: Promise<IpcResult<T>>): Promise<T> {
  const result = await request;
  if (!result.ok) throw new Error(result.error.message);
  return result.data;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}
