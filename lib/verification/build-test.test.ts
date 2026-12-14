import { describe, expect, it } from 'vitest';
import { buildPassed, buildTestLine, parseNodeTest } from './build-test';

const summary = (pass: number, fail: number) => `TAP version 13\nok 1 - splits tips\n# tests ${pass + fail}\n# pass ${pass}\n# fail ${fail}\n`;

describe('#76 build tests', () => {
  it('reads node --test counts', () => {
    expect(parseNodeTest(summary(4, 0), 0)).toMatchObject({ passed: 4, failed: 0, exitCode: 0 });
    expect(parseNodeTest('ℹ tests 3\nℹ pass 2\nℹ fail 1\n', 1)).toMatchObject({ passed: 2, failed: 1 });
  });
  it('passes only when tests ran and none failed', () => {
    expect(buildPassed(parseNodeTest(summary(4, 0), 0))).toBe(true);
    expect(buildPassed(parseNodeTest(summary(3, 1), 1))).toBe(false);
    expect(buildPassed(parseNodeTest(summary(0, 0), 0))).toBe(false); // no tests is not a pass
    expect(buildTestLine(parseNodeTest('', 1))).toBe('No tests ran in the Vercel Sandbox (exit 1).');
    expect(buildTestLine(parseNodeTest(summary(4, 0), 0))).toBe('Tests passed in a Vercel Sandbox: 4 passed, 0 failed.');
  });
});
