// #76 a built idea proves itself: its own tests run in a Vercel Sandbox (never on the worker's machine,
// since the code is model-written), and the result goes on the build's note
import { Sandbox } from '@vercel/sandbox';
import { cloneDir, stripAnsi } from './verify';

export type BuildTest = { exitCode: number; passed: number; failed: number; output: string };

/** counts from node's test runner summary ("# pass 4", "# fail 0"); a run with no tests passes nothing */
export function parseNodeTest(out: string, exitCode: number): BuildTest {
  const n = (k: string) => Number(out.match(new RegExp(`^[#ℹ] ${k} (\\d+)`, 'm'))?.[1] ?? 0);
  return { exitCode, passed: n('pass'), failed: n('fail'), output: out.slice(-4000) };
}

/** true only if tests ran and none failed */
export const buildPassed = (t: BuildTest) => t.exitCode === 0 && t.passed > 0 && t.failed === 0;

export function buildTestLine(t: BuildTest): string {
  if (buildPassed(t)) return `Tests passed in a Vercel Sandbox: ${t.passed} passed, 0 failed.`;
  if (t.passed + t.failed === 0) return `No tests ran in the Vercel Sandbox (exit ${t.exitCode}).`;
  return `Tests failed in a Vercel Sandbox: ${t.passed} passed, ${t.failed} failed.`;
}

export async function testBuild(input: { repoUrl: string; branch: string; dir: string }): Promise<BuildTest> {
  if (!/^[\w./-]+$/.test(input.dir) || input.dir.includes('..')) throw new Error(`unsafe build dir: ${input.dir}`);
  const sandbox = await Sandbox.create({ source: { type: 'git', url: input.repoUrl, revision: input.branch }, timeout: 5 * 60 * 1000 });
  try {
    const run = await sandbox.runCommand({ cmd: 'bash', args: ['-c', `cd ${input.dir} && node --test 2>&1`], cwd: cloneDir(input.repoUrl) });
    return parseNodeTest(stripAnsi(await run.output('both')), run.exitCode ?? -1);
  } finally {
    await sandbox.stop();
  }
}
