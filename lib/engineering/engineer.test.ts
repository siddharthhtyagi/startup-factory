import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { branchFor, runEngineering, type Agent } from './engineer';
import { factoryEnv } from './factory-env';

const sh = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function put(root: string, path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

// A throwaway "origin" (bare) plus a clone, laid out like the real repo.
let tmp: string, origin: string, repo: string;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), 'sf-eng-'));
  origin = join(tmp, 'origin.git');
  repo = join(tmp, 'repo');
  sh(tmp, 'init', '-q', '--bare', '-b', 'main', origin);
  sh(tmp, 'clone', '-q', origin, repo);
  put(repo, 'demo-product/src/incidents.ts', 'export const x = 1;\n');
  put(repo, 'tests/acceptance/filter.test.ts', 'trusted\n');
  put(repo, 'package.json', '{}\n');
  sh(repo, 'add', '-A');
  sh(repo, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'init');
  sh(repo, 'push', '-q', 'origin', 'main');
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const edit = (path: string, text = 'changed\n'): Agent => async (cwd) => put(join(cwd, '..'), path, text);
const remoteBranches = () => sh(origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads');

describe('runEngineering (#11)', () => {
  it('commits an in-scope edit on sf/<taskId> and pushes it', async () => {
    const r = await runEngineering({ repoRoot: repo, taskId: 'engineer:I-1:a0', prompt: 'p', agent: edit('demo-product/src/incidents.ts') });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.branch).toBe('sf/engineer-I-1-a0');
    expect(r.changedPaths).toEqual(['demo-product/src/incidents.ts']);
    expect(sh(origin, 'rev-parse', `refs/heads/${r.branch}`)).toBe(r.sha);
    expect(sh(origin, 'log', '-1', '--format=%an', r.sha)).toBe('engineer-1');
  });

  it('rejects an edit to the trusted tests and pushes nothing', async () => {
    const r = await runEngineering({
      repoRoot: repo, taskId: 't2', prompt: 'p',
      agent: async (cwd, p) => { await edit('demo-product/src/incidents.ts')(cwd, p); await edit('tests/acceptance/filter.test.ts', 'weakened\n')(cwd, p); },
    });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('out of scope: tests/acceptance/filter.test.ts') });
    expect(remoteBranches()).toBe('main');
    expect(sh(repo, 'branch', '--list', 'sf/t2')).toBe(''); // local candidate branch discarded too
  });

  it('rejects an edit outside demo-product/ even when nothing else changed', async () => {
    const r = await runEngineering({ repoRoot: repo, taskId: 't3', prompt: 'p', agent: edit('package.json', '{"scripts":{}}\n') });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('out of scope: package.json') });
    expect(remoteBranches()).toBe('main');
  });

  it('#76 builds a new idea in its own folder, created on the fly, and keeps it there', async () => {
    const write: Agent = async (cwd) => put(cwd, 'README.md', 'hello\n');
    const r = await runEngineering({ repoRoot: repo, taskId: 'idea-build:loop-a', prompt: 'p', agent: write, productPath: 'builds/loop-a/' });
    expect(r).toMatchObject({ ok: true, changedPaths: ['builds/loop-a/README.md'] });
    const escape: Agent = async (cwd, p) => { await write(cwd, p); await edit('demo-product/src/incidents.ts')(cwd, p); };
    const bad = await runEngineering({ repoRoot: repo, taskId: 'idea-build:loop-b', prompt: 'p', agent: escape, productPath: 'builds/loop-b/' });
    expect(bad).toMatchObject({ ok: false, reason: expect.stringContaining('(only builds/loop-b/ may change)') });
  });

    it('rejects an empty diff', async () => {
    const r = await runEngineering({ repoRoot: repo, taskId: 't4', prompt: 'p', agent: async () => {} });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('empty diff') });
  });

  it('rejects when the agent fails, and cleans up', async () => {
    const r = await runEngineering({ repoRoot: repo, taskId: 't5', prompt: 'p', agent: async () => { throw new Error('boom'); } });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('boom') });
    expect(sh(repo, 'worktree', 'list').split('\n')).toHaveLength(1);
  });

  it('turns task ids into safe branch names', () => {
    expect(branchFor('verify:I-1:abc')).toBe('sf/verify-I-1-abc');
    expect(() => branchFor('::')).toThrow();
  });
});

describe('factoryEnv', () => {
  it('passes only FACTORY_API_KEY, PATH and HOME', () => {
    const env = factoryEnv({ FACTORY_API_KEY: ' k ', PATH: '/bin', HOME: '/h', VERCEL_OIDC_TOKEN: 's', GITHUB_TOKEN: 'g', AWS_SECRET_ACCESS_KEY: 'a' });
    expect(env).toEqual({ FACTORY_API_KEY: 'k', PATH: '/bin', HOME: '/h' });
  });
  it('refuses to start without a key', () => {
    expect(() => factoryEnv({ PATH: '/bin' })).toThrow('FACTORY_API_KEY');
  });
});
