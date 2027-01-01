import { describe, expect, it } from 'vitest';
import { AppPingResultSchema } from './ipc.js';
import type { AppPingResult } from './ipc.js';

describe('AppPingResultSchema', () => {
  it('accepts the exact successful ping result', () => {
    const result: AppPingResult = { ok: true, message: 'pong' };
    expect(AppPingResultSchema.parse(result)).toEqual({
      ok: true,
      message: 'pong',
    });
  });

  it.each([
    null,
    {},
    { ok: false, message: 'pong' },
    { ok: true, message: 'not-pong' },
    { ok: true, message: 'pong', extra: true },
  ])('rejects invalid or non-exact results: %o', (value) => {
    expect(AppPingResultSchema.safeParse(value).success).toBe(false);
  });
});
