import { z } from 'zod';
import type { IpcErrorCode, IpcResult } from '../../shared/ipc';
import { AppError } from '../errors';

/**
 * Wraps an IPC operation with sender verification, input validation and safe error reporting.
 * It has no Electron dependency so every rule can be unit tested.
 */
export function createHandler<S extends z.ZodType, R>(options: {
  schema: S;
  isTrustedSender: (senderUrl: string) => boolean;
  run: (input: z.output<S>) => R | Promise<R>;
}) {
  return async (senderUrl: string, payload: unknown): Promise<IpcResult<R>> => {
    if (!options.isTrustedSender(senderUrl)) {
      return failure('FORBIDDEN', 'This request came from an untrusted page.');
    }
    const parsed = options.schema.safeParse(payload);
    if (!parsed.success) {
      return failure('INVALID_REQUEST', z.prettifyError(parsed.error));
    }
    try {
      return { ok: true, data: await options.run(parsed.data) };
    } catch (error) {
      // Expected failures carry a message written for the user.
      if (error instanceof AppError) return failure(error.code, error.message);
      console.error('IPC operation failed.', error);
      return failure('INTERNAL', 'ASCEND could not complete that action.');
    }
  };
}

function failure(code: IpcErrorCode, message: string) {
  return { ok: false as const, error: { code, message } };
}
