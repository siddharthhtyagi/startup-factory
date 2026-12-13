// #45 Executor for the auto-merge gate: merges an exact candidate sha into the target's
// integration branch with the local worker's git. Only runs after onMergeCheck said yes.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './git';

const MERGER = ['-c', 'user.name=coordinator', '-c', 'user.email=coordinator@startup-factory.invalid'];

export function mergeIntoIntegration(opts: {
  repoRoot: string;
  sha: string;
  into: string;
  message: string;
  remote?: string; // default origin
  base?: string; // where the integration branch starts if it doesn't exist yet, default main
  push?: boolean; // default true
}): { mergeSha: string; created: boolean } {
  const { repoRoot, sha, into, message, remote = 'origin', base = 'main', push = true } = opts;
  if (into === 'main' || into === base) throw new Error(`refusing to merge into ${into}: main runs and deploys the orchestrator`);
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`not a full SHA: ${sha}`);

  git(repoRoot, ['fetch', '-q', remote, base]);
  const exists = git(repoRoot, ['ls-remote', '--heads', remote, into]) !== '';
  if (exists) git(repoRoot, ['fetch', '-q', remote, `refs/heads/${into}:refs/remotes/${remote}/${into}`]);
  git(repoRoot, ['cat-file', '-e', `${sha}^{commit}`]); // the candidate must already be fetched

  const dir = mkdtempSync(join(tmpdir(), 'sf-merge-'));
  rmSync(dir, { recursive: true });
  git(repoRoot, ['worktree', 'add', '-q', '--detach', dir, exists ? `${remote}/${into}` : `${remote}/${base}`]);
  try {
    try {
      git(dir, [...MERGER, 'merge', '-q', '--no-ff', '-m', message, sha]);
    } catch (e) {
      try { git(dir, ['merge', '--abort']); } catch { /* nothing to abort */ }
      throw new Error(`merge conflict merging ${sha.slice(0, 7)} into ${into}: ${(e as Error).message}`);
    }
    const mergeSha = git(dir, ['rev-parse', 'HEAD']);
    if (push) git(dir, ['push', '-q', remote, `HEAD:refs/heads/${into}`]);
    return { mergeSha, created: !exists };
  } finally {
    try { git(repoRoot, ['worktree', 'remove', '--force', dir]); } catch { /* already gone */ }
  }
}
