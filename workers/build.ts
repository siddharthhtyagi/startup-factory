// engineer-1 (#11) and verifier-1 (#12) as worker profiles. Each wraps one tested step and hands
// the result to the coordinator rules, which decide what comes next.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { onEngineeringResult, onVerification } from '../lib/coordinator/rules';
import type { EngineeringIssue } from '../lib/domain/schemas';
import { runEngineering } from '../lib/engineering/engineer';
import { verificationSummary, verifyCandidate, writeReport } from '../lib/verification/verify';
import type { Worker } from './profiles';
import * as store from './store';

const repoRoot = () => process.cwd();

// task ids carry the issue: engineer:I-1:a0, verify:I-1:<sha>
export function issueFor(taskId: string): EngineeringIssue {
  const id = taskId.match(/\bI-\d+\b/)?.[0];
  const issue = store.issues().find((i) => i.id === id);
  if (!issue) throw new Error(`no engineering issue for task ${taskId}`);
  return issue;
}

export function engineeringPrompt(issue: EngineeringIssue): string {
  return `You are working in a small TypeScript module (this directory). Implement this ${issue.type.toLowerCase()}:

${issue.title}
${issue.acceptanceCriteria.map((c) => `- ${c}`).join('\n')}

Add tests for it in src/ using node:test, in the style of the existing tests.
Run \`npm test\` and make sure everything passes. Only modify files in this directory.
Do not commit; just leave the changes in the working tree.`;
}

// the branch that holds a candidate sha, found on the remote so no extra task data is needed
export function branchForSha(sha: string, lsRemote: string): string {
  const line = lsRemote.split('\n').find((l) => l.startsWith(sha));
  if (!line) throw new Error(`no sf/* branch points at ${sha}`);
  return line.split(/\s+/)[1].replace(/^refs\/heads\//, '');
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: repoRoot(), encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();

export const engineer: Worker = {
  name: 'engineer-1',
  channel: 'product-development',
  capability: 'engineering',
  async run({ taskId, meta }) {
    const issue = issueFor(taskId);
    const r = await runEngineering({ repoRoot: repoRoot(), taskId, prompt: engineeringPrompt(issue) });
    const actions = onEngineeringResult({ issue, sha: r.ok ? r.sha : '', changedPaths: r.changedPaths, knowledgeRevision: meta.knowledgeRevision });
    const summary = r.ok
      ? `${issue.id}: pushed ${r.branch} @ ${r.sha.slice(0, 7)} (${r.changedPaths.join(', ')})`
      : `${issue.id}: rejected, ${r.reason}`;
    return { summary, actions };
  },
};

export const verifier: Worker = {
  name: 'verifier-1',
  channel: 'verification',
  capability: 'verification',
  async run({ taskId, meta }) {
    const issue = issueFor(taskId);
    const sha = issue.candidateSha ?? taskId.split(':').at(-1)!;
    const branch = branchForSha(sha, git('ls-remote', 'origin', 'refs/heads/sf/*'));
    const vitestVersion = JSON.parse(readFileSync('package.json', 'utf8')).devDependencies.vitest.replace(/^[^\d]*/, '');
    const { setupOutput: _setup, ...result } = await verifyCandidate({ repoUrl: git('remote', 'get-url', 'origin'), branch, sha, vitestVersion });
    writeReport(repoRoot(), { ...result, branch });
    const actions = onVerification({ issue, result, hypotheses: store.hypotheses(), knowledgeRevision: meta.knowledgeRevision });
    return { summary: verificationSummary(result), actions };
  },
};
