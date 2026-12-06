/** A failure the user can understand and act on. Its message is shown in the interface. */
export class AppError extends Error {
  constructor(
    readonly code: 'NOT_FOUND' | 'CONFLICT',
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
