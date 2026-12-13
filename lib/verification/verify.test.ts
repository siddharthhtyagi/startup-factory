import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cloneDir, setupScript, verificationSummary, writeReport } from './verify';

const sh = (cwd: string, cmd: string, args: string[]) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const git = (cwd: string, ...a: string[]) => sh(cwd, 'git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a]);
const put = (root: string, p: string, t: string) => {
  mkdirSync(dirname(join(root, p)), { recursive: true });
  writeFileSync(join(root, p), t);
};

describe('cloneDir', () => {
  it('matches where the sandbox image clones a git source', () => {
    expect(cloneDir('https://github.com/siddharthhtyagi/startup-factory.git')).toBe('/vercel/startup-factory');
    expect(cloneDir('https://github.com/a/b/')).toBe('/vercel/b');
  });
});

// Runs the sandbox setup's git part against a real local origin: a candidate that weakened
// the tests must end up with main's tests, at exactly the candidate SHA.
describe('setupScript (git part, run locally)', () => {
  let tmp: string, origin: string, work: string, sha: string;
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'sf-verify-'));
    origin = join(tmp, 'origin.git');
    const seed = join(tmp, 'seed');
    git(tmp, 'init', '-q', '--bare', '-b', 'main', origin);
    git(tmp, 'clone', '-q', origin, seed);
    put(seed, 'tests/acceptance/filter.test.ts', 'TRUSTED\n');
    put(seed, 'vitest.config.ts', 'TRUSTED CONFIG\n');
    put(seed, 'demo-product/src/a.ts', 'v1\n');
    git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'main'); git(seed, 'push', '-q', 'origin', 'main');
    git(seed, 'switch', '-q', '-c', 'sf/bad');
    put(seed, 'tests/acceptance/filter.test.ts', 'WEAKENED\n');
    put(seed, 'tests/acceptance/extra.test.ts', 'PLANTED\n');
    put(seed, 'vitest.config.ts', 'EVIL CONFIG\n');
    put(seed, 'demo-product/src/a.ts', 'v2\n');
    git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'candidate'); git(seed, 'push', '-q', 'origin', 'sf/bad');
    sha = git(seed, 'rev-parse', 'HEAD');
    work = join(tmp, 'work');
    git(tmp, 'clone', '-q', '--branch', 'sf/bad', origin, work);
  });
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  const gitPart = (s: string) => s.split('\n').filter((l) => !l.includes('sf-tools')).join('\n');

  it('checks out the exact SHA and restores tests/ and vitest.config.ts from main', () => {
    sh(work, 'bash', ['-c', gitPart(setupScript({ branch: 'sf/bad', sha, trustedRef: 'main', vitestVersion: '5.1.2' }))]);
    expect(git(work, 'rev-parse', 'HEAD')).toBe(sha);
    expect(readFileSync(join(work, 'tests/acceptance/filter.test.ts'), 'utf8')).toBe('TRUSTED\n');
    expect(() => readFileSync(join(work, 'tests/acceptance/extra.test.ts'))).toThrow(); // planted test removed
    expect(readFileSync(join(work, 'vitest.config.ts'), 'utf8')).toBe('TRUSTED CONFIG\n');
    expect(readFileSync(join(work, 'demo-product/src/a.ts'), 'utf8')).toBe('v2\n'); // candidate code kept
  });

  it('fails instead of testing the wrong commit', () => {
    const wrong = 'f'.repeat(40);
    expect(() => sh(work, 'bash', ['-c', gitPart(setupScript({ branch: 'sf/bad', sha: wrong, trustedRef: 'main', vitestVersion: '5.1.2' }))])).toThrow();
  });
});

describe('reports', () => {
  it('writes workspace/artifacts/verification/<sha>.json and summarizes', () => {
    const root = mkdtempSync(join(tmpdir(), 'sf-report-'));
    const r = { sha: 'a'.repeat(40), command: 'x', exitCode: 1, output: 'o', timestamp: '2026-12-13T21:00:00.000Z' };
    const rel = writeReport(root, r);
    expect(rel).toBe(`workspace/artifacts/verification/${'a'.repeat(40)}.json`);
    expect(JSON.parse(readFileSync(join(root, rel), 'utf8'))).toEqual(r);
    expect(verificationSummary(r)).toBe('FAIL aaaaaaa: `x` exited 1 at 2026-12-13T21:00:00.000Z');
    rmSync(root, { recursive: true, force: true });
  });
});

describe('verificationSummary with a computed verdict (#51)', () => {
  it('leads with the code-computed overall and says customer validation is pending', () => {
    const r = { sha: 'a'.repeat(40), command: 'x', exitCode: 0, output: '', timestamp: '2026-12-13T21:00:00.000Z' };
    const s = verificationSummary(r, {
      sha: r.sha, overall: 'INCOMPLETE', customer_validation: 'PENDING', exitCode: 0, summary_for_founder: '',
      criteria: [{ criterion: 'a', tests: ['t'], mapped: true }, { criterion: 'b', tests: [], mapped: false }],
      reasons: ['no trusted test mapped to: b'],
    });
    expect(s.split('\n')).toEqual([
      'INCOMPLETE (no trusted test mapped to: b)',
      'PASS aaaaaaa: `x` exited 0 at 2026-12-13T21:00:00.000Z',
      'criteria mapped to trusted tests: 1/2 · customer validation: PENDING',
    ]);
  });
});
