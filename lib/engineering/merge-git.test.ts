import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mergeIntoIntegration } from './merge-git';

const git = (cwd: string, ...a: string[]) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const put = (root: string, p: string, t: string) => {
  mkdirSync(dirname(join(root, p)), { recursive: true });
  writeFileSync(join(root, p), t);
};

describe('mergeIntoIntegration (local git, real repo)', () => {
  let tmp: string, origin: string, seed: string, work: string;
  const candidate = (branch: string, file: string, text: string) => {
    git(seed, 'switch', '-q', '-c', branch, 'main');
    put(seed, file, text);
    git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', branch); git(seed, 'push', '-q', 'origin', branch);
    return git(seed, 'rev-parse', 'HEAD');
  };
  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'sf-merge-test-'));
    origin = join(tmp, 'origin.git');
    seed = join(tmp, 'seed');
    git(tmp, 'init', '-q', '--bare', '-b', 'main', origin);
    git(tmp, 'clone', '-q', origin, seed);
    put(seed, 'demo-product/src/a.ts', 'v1\n');
    git(seed, 'add', '-A'); git(seed, 'commit', '-q', '-m', 'main'); git(seed, 'push', '-q', 'origin', 'main');
    work = join(tmp, 'work');
    git(tmp, 'clone', '-q', origin, work);
  });
  afterEach(() => rmSync(tmp, { recursive: true, force: true }));

  it('creates product from main, merges the exact sha, pushes, and leaves main alone', () => {
    const sha = candidate('sf/one', 'demo-product/src/b.ts', 'b\n');
    git(work, 'fetch', '-q', 'origin', 'sf/one');
    const mainBefore = git(work, 'rev-parse', 'origin/main');
    const r = mergeIntoIntegration({ repoRoot: work, sha, into: 'product', message: 'merge I-1' });
    expect(r.created).toBe(true);
    expect(git(origin, 'rev-parse', 'refs/heads/product')).toBe(r.mergeSha);
    expect(git(origin, 'rev-parse', `${r.mergeSha}^2`)).toBe(sha);
    expect(git(origin, 'rev-parse', 'refs/heads/main')).toBe(mainBefore);

    // a second candidate merges on top of the existing product branch
    const sha2 = candidate('sf/two', 'demo-product/src/c.ts', 'c\n');
    git(work, 'fetch', '-q', 'origin', 'sf/two');
    const r2 = mergeIntoIntegration({ repoRoot: work, sha: sha2, into: 'product', message: 'merge I-2' });
    expect(r2.created).toBe(false);
    expect(git(origin, 'rev-parse', `${r2.mergeSha}^1`)).toBe(r.mergeSha);
    expect(git(work, 'worktree', 'list').split('\n')).toHaveLength(1); // temp worktree cleaned up
  });

  it('refuses main and short shas', () => {
    expect(() => mergeIntoIntegration({ repoRoot: work, sha: 'a'.repeat(40), into: 'main', message: 'm' })).toThrow(/refusing/);
    expect(() => mergeIntoIntegration({ repoRoot: work, sha: 'abc', into: 'product', message: 'm' })).toThrow(/full SHA/);
  });

  it('reports a conflict and pushes nothing', () => {
    const a = candidate('sf/a', 'demo-product/src/a.ts', 'A\n');
    const b = candidate('sf/b', 'demo-product/src/a.ts', 'B\n');
    git(work, 'fetch', '-q', 'origin', 'sf/a', 'sf/b');
    const r = mergeIntoIntegration({ repoRoot: work, sha: a, into: 'product', message: 'a' });
    expect(() => mergeIntoIntegration({ repoRoot: work, sha: b, into: 'product', message: 'b' })).toThrow(/merge conflict/);
    expect(git(origin, 'rev-parse', 'refs/heads/product')).toBe(r.mergeSha);
  });
});
