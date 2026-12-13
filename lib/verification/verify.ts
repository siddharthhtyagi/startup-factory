/**
 * #12 Verification step. A Vercel Sandbox checks out the candidate at its exact SHA,
 * replaces tests/ (and the vitest config) with the trusted copy from main, and runs the
 * trusted command. The candidate can't weaken the tests: whatever it did to tests/ is
 * thrown away before anything runs.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Sandbox } from '@vercel/sandbox';
import { VerificationResult } from '../domain/schemas';
import { acceptanceDir, getTarget, productDir, type Target } from '../target';
import type { VerificationReport } from './verdict';

/** Replaced with main's copy before anything runs: the acceptance tests' top folder and the vitest config. */
export const trustedPaths = (t: Target = getTarget()) => [t.acceptance_path.split('/')[0], 'vitest.config.ts'];
export const verifyCommand = (t: Target = getTarget()) => `npx vitest run ${acceptanceDir(t)} && cd ${productDir(t)} && npm test`;
const MAX_OUTPUT = 20_000;
// eslint-disable-next-line no-control-regex
export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

export type VerifyInput = {
  repoUrl: string; // public https URL (Sandbox needs no token for this repo)
  branch: string; // candidate branch, e.g. sf/engineer-filter-1
  sha: string; // exact 40-char SHA to verify
  trustedRef?: string; // default 'main'
  vitestVersion: string; // pinned so the sandbox runs what CI runs
};

/** Clone dir of a git source in the default image: /vercel/<repo-name> (verified in #5). */
export function cloneDir(repoUrl: string): string {
  return `/vercel/${repoUrl.replace(/\/+$/, '').split('/').pop()!.replace(/\.git$/, '')}`;
}

/** Setup script: exact SHA, trusted tests from main, vitest outside the repo. Fails loudly. */
export function setupScript(i: Required<Omit<VerifyInput, 'repoUrl'>>, TRUSTED_PATHS = trustedPaths()): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  return [
    'set -euo pipefail',
    `git fetch -q --depth 50 origin ${q(`refs/heads/${i.branch}`)}`,
    `git checkout -q --detach ${q(i.sha)}`,
    `test "$(git rev-parse HEAD)" = ${q(i.sha)} || { echo "HEAD is not ${i.sha}"; exit 1; }`,
    `git fetch -q --depth 1 origin ${q(i.trustedRef)}`,
    `rm -rf ${TRUSTED_PATHS.join(' ')}`,
    `git checkout -q FETCH_HEAD -- ${TRUSTED_PATHS.join(' ')}`,
    `echo "trusted ${TRUSTED_PATHS.join(', ')} from ${i.trustedRef} @ $(git rev-parse FETCH_HEAD)"`,
    'mkdir -p /tmp/sf-tools && (cd /tmp/sf-tools && npm init -y >/dev/null && npm install --silent --no-audit --no-fund vitest@' +
      q(i.vitestVersion) + ')',
    'rm -rf node_modules && ln -s /tmp/sf-tools/node_modules node_modules',
  ].join('\n');
}

export async function verifyCandidate(input: VerifyInput): Promise<VerificationResult & { setupOutput: string }> {
  if (!/^[0-9a-f]{40}$/.test(input.sha)) throw new Error(`not a full SHA: ${input.sha}`);
  const i = { trustedRef: 'main', ...input };
  const cwd = cloneDir(i.repoUrl);
  const sandbox = await Sandbox.create({
    source: { type: 'git', url: i.repoUrl, revision: i.branch },
    timeout: 10 * 60 * 1000,
  });
  try {
    const setup = await sandbox.runCommand({ cmd: 'bash', args: ['-c', setupScript(i)], cwd });
    const setupOutput = await setup.output('both');
    if (setup.exitCode !== 0) throw new Error(`sandbox setup failed (exit ${setup.exitCode}):\n${setupOutput}`);

    const command = verifyCommand();
    const run = await sandbox.runCommand({ cmd: 'bash', args: ['-c', command], cwd });
    const out = stripAnsi(await run.output("both"));
    return {
      ...VerificationResult.parse({
        sha: i.sha,
        command,
        exitCode: run.exitCode ?? -1,
        output: out.length > MAX_OUTPUT ? '…(truncated)\n' + out.slice(-MAX_OUTPUT) : out,
        timestamp: new Date().toISOString(),
      }),
      setupOutput,
    };
  } finally {
    await sandbox.stop();
  }
}

/** Writes workspace/artifacts/verification/<sha>.json; returns its repo-relative path. */
export function writeReport(repoRoot: string, r: VerificationResult & { branch?: string; verdict?: VerificationReport }): string {
  const rel = join('workspace', 'artifacts', 'verification', `${r.sha}.json`);
  mkdirSync(join(repoRoot, 'workspace', 'artifacts', 'verification'), { recursive: true });
  writeFileSync(join(repoRoot, rel), JSON.stringify(r, null, 2) + '\n');
  return rel;
}

/** Text for the structured reply on the verify task (the worker, #9, posts it). */
export function verificationSummary(r: VerificationResult, verdict?: VerificationReport): string {
  const line = `${r.exitCode === 0 ? 'PASS' : 'FAIL'} ${r.sha.slice(0, 7)}: \`${r.command}\` exited ${r.exitCode} at ${r.timestamp}`;
  if (!verdict) return line;
  const why = verdict.reasons.length ? ` (${verdict.reasons.join('; ')})` : '';
  const mapped = verdict.criteria.filter((c) => c.mapped).length;
  return `${verdict.overall}${why}\n${line}\ncriteria mapped to trusted tests: ${mapped}/${verdict.criteria.length} · customer validation: ${verdict.customer_validation}` +
    (verdict.summary_for_founder ? `\n${verdict.summary_for_founder}` : '');
}
