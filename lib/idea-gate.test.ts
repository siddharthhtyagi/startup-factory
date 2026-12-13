import { afterEach, describe, expect, it } from 'vitest';
import { createLimiter, ideaChatEnabled, passcodeOk } from './idea-gate';

afterEach(() => {
  delete process.env.SF_DEMO_PASSCODE;
  delete process.env.SF_ENABLE_IDEA_CHAT;
});

describe('idea gate', () => {
  it('needs the passcode only when one is set', () => {
    expect(passcodeOk(undefined)).toBe(true);
    process.env.SF_DEMO_PASSCODE = 'sleigh';
    expect(passcodeOk('nope')).toBe(false);
    expect(passcodeOk(undefined)).toBe(false);
    expect(passcodeOk(' sleigh ')).toBe(true);
  });

  it('can switch the chat off', () => {
    expect(ideaChatEnabled()).toBe(true);
    process.env.SF_ENABLE_IDEA_CHAT = 'false';
    expect(ideaChatEnabled()).toBe(false);
  });

  it('caps ideas per minute and in total', () => {
    const l = createLimiter(2, 60_000);
    expect(l.check(0)).toBeNull();
    l.take(0);
    expect(l.check(10_000)).toMatch(/50 seconds/);
    expect(l.check(61_000)).toBeNull();
    l.take(61_000);
    expect(l.check(200_000)).toMatch(/2 ideas/);
  });
});
