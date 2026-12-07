export interface IBackoffOptions {
  baseMs: number;
  maxMs: number;
}

/** Exponential backoff: base, 2×base, 4×base … capped at max. `failures` starts at 1. */
export const backoffDelay = (failures: number, { baseMs, maxMs }: IBackoffOptions): number =>
  Math.min(baseMs * 2 ** Math.max(0, failures - 1), maxMs);
