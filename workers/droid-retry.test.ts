import { describe, expect, it } from 'vitest';
import { BACKOFF_MS, isTransient } from './droid';

describe('a busy Factory API is waited out, not failed on', () => {
  it('treats the SDK busy and connection errors as transient', () => {
    expect(isTransient(new Error('Factory API is temporarily unavailable. Please try again.'))).toBe(true);
    expect(isTransient(new Error('Too many connection attempts. Please wait a moment and try again.'))).toBe(true);
    expect(isTransient(new Error('Relay connection timed out.'))).toBe(true);
    expect(isTransient(new Error('socket hang up'))).toBe(true);
  });
  it('still fails fast on real mistakes', () => {
    expect(isTransient(new Error('FACTORY_API_KEY is not set'))).toBe(false);
    expect(isTransient(new Error('Expected string, received number'))).toBe(false);
  });
  it('waits longer each time, about 100s in all', () => {
    expect(BACKOFF_MS).toEqual([10_000, 30_000, 60_000]);
  });
});
