/**
 * #11 Engineering step. The coordinator (trusted) owns git: it makes a disposable worktree on
 * `sf/<taskId>`, lets an agent edit files in `<worktree>/<product_path>`, then commits, checks
 * the diff's scope, and pushes. The agent never commits or pushes, and never sees a GitHub
 * token: the Factory runner gets an environment holding only FACTORY_API_KEY (plus PATH/HOME).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { outOfScopePaths } from '../coordinator/rules';
import { getTarget, productDir } from '../target';
import { factoryEnv } from './factory-env';
import { git } from './git';

const COMMITTER = ['-c', 'user.name=engineer-1', '-c', 'user.email=engineer-1@startup-factory.invalid'];

/** Edits files under `cwd` (= <worktree>/<product_path>). Must not commit. */
export type Agent = (cwd: string, prompt: string) => Promise<void>;

export type EngineeringResult =
  | { ok: true; branch: string; sha: string; baseSha: string; changedPaths: string[]; pushed: boolean }
  | { ok: false; branch: string; reason: string; changedPaths: string[] };

export function branchFor(taskId: string): string {
  const safe = taskId.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!safe) throw new Error(`invalid taskId: ${taskId}`);
  return `sf/${safe}`;
}

export function createWorktree(repoRoot: string, taskId: string, base: string) {
  const branch = branchFor(taskId);
  const dir = resolve(repoRoot, '.worktrees', branch.slice(3));
  if (existsSync(dir)) throw new Error(`worktree already exists: ${dir}`);
  mkdirSync(resolve(repoRoot, '.worktrees'), { recursive: true });
  git(repoRoot, ['worktree', 'add', '-b', branch, dir, base]);
  return { branch, dir, baseSha: git(dir, ['rev-parse', 'HEAD']) };
}

export function removeWorktree(repoRoot: string, dir: string, branch?: string) {
  try { git(repoRoot, ['worktree', 'remove', '--force', dir]); } catch { /* already gone */ }
  if (branch) try { git(repoRoot, ['branch', '-D', branch]); } catch { /* already gone */ }
}

/** The real agent: one Factory Droid session in a child process with a stripped environment. */
export const factoryAgent: Agent = (cwd, prompt) =>
  new Promise((ok, fail) => {
    const child = spawn(process.execPath, ['--import', 'tsx', resolve(import.meta.dirname, 'droid-child.ts')], {
      cwd,
      env: factoryEnv(process.env) as unknown as NodeJS.ProcessEnv,
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    child.on('error', fail);
    child.on('exit', (code) => (code === 0 ? ok() : fail(new Error(`factory session exited ${code}`))));
    child.stdin.end(prompt);
  });

export async function runEngineering(opts: {
  repoRoot: string;
  taskId: string;
  prompt: string;
  base?: string; // default origin/main
  agent?: Agent;
  push?: boolean; // default true
  remote?: string; // default origin
  keepWorktree?: boolean;
  productPath?: string; // #76 repo-relative folder the agent may change, "a/b/"; default the target's product_path
}): Promise<EngineeringResult> {
  const { repoRoot, taskId, prompt, agent = factoryAgent, push = true, remote = 'origin' } = opts;
  const wt = createWorktree(repoRoot, taskId, opts.base ?? `${remote}/main`);
  const reject = (reason: string, changedPaths: string[] = []): EngineeringResult => {
    removeWorktree(repoRoot, wt.dir, wt.branch);
    return { ok: false, branch: wt.branch, reason, changedPaths };
  };
  try {
    const scope = { ...getTarget(), product_path: opts.productPath ?? getTarget().product_path };
    const cwd = join(wt.dir, productDir(scope));
    mkdirSync(cwd, { recursive: true }); // a new idea's folder does not exist yet
    await agent(cwd, prompt);

    // Trusted commit. Anything the agent left anywhere in the worktree is included, so it is
    // seen by the scope check rather than silently dropped.
    git(wt.dir, ['add', '-A']);
    if (!git(wt.dir, ['status', '--porcelain'])) return reject('empty diff: agent changed nothing');
    git(wt.dir, [...COMMITTER, 'commit', '-q', '--no-verify', '-m', `sf(${taskId}): candidate by engineer-1`]);

    const changedPaths = git(wt.dir, ['diff', '--name-only', wt.baseSha, 'HEAD']).split('\n').filter(Boolean);
    const bad = outOfScopePaths(changedPaths, scope);
    if (bad.length) return reject(`out of scope: ${bad.join(', ')} (only ${scope.product_path} may change)`, changedPaths);

    const sha = git(wt.dir, ['rev-parse', 'HEAD']);
    if (push) git(wt.dir, ['push', '-q', remote, `${wt.branch}:refs/heads/${wt.branch}`]);
    if (!opts.keepWorktree) removeWorktree(repoRoot, wt.dir);
    return { ok: true, branch: wt.branch, sha, baseSha: wt.baseSha, changedPaths, pushed: push };
  } catch (e) {
    return reject(`engineering failed: ${(e as Error).message}`);
  }
}
