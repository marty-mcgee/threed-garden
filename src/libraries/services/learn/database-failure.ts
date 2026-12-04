export function databaseFailure(error: unknown) {
  let cause = error;
  for (let depth = 0; depth < 5 && cause && typeof cause === 'object'; depth++) {
    const current = cause as { code?: unknown; constraint?: unknown; message?: unknown; cause?: unknown };
    if (typeof current.code === 'string' && /^[0-9A-Z]{5}$/.test(current.code)) return current;
    cause = current.cause;
  }
}
