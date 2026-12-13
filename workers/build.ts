// engineer-1 (#11) and verifier-1 (#12) as worker profiles. Each wraps one tested step and hands
// the result to the coordinator rules, which decide what comes next.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { onEngineeringResult, onVerification } from '../lib/coordinator/rules';
import type { EngineeringIssue, SfTaskMeta } from '../lib/domain/schemas';
import { runEngineering } from '../lib/engineering/engineer';
import { verificationSummary, verifyCandidate, writeReport } from '../lib/verification/verify';
import type { Worker } from './profiles';
import * as store from './store';

const repoRoot = () => process.cwd();

// the board's task id is its own (msg_...), so the issue comes from the task data:
// engineering tasks carry the authorizing hypothesis and attempt, verify tasks carry the candidate sha
export function issueForEngineering(meta: SfTaskMeta, issues: EngineeringIssue[]): EngineeringIssue {
  const ref = meta.authorizationRef;
  const issue = issues.find(
    (i) => i.status === 'READY' && i.attempt === meta.attempt && i.authorizedBy?.hypothesisId === ref?.hypothesisId && i.authorizedBy?.version === ref?.version,
  );
  if (!issue) throw new Error(`no READY issue for ${ref?.hypothesisId} v${ref?.version} attempt ${meta.attempt}`);
  return issue;
}

export function issueForVerification(meta: SfTaskMeta, issues: EngineeringIssue[]): EngineeringIssue {
  const issue = issues.find((i) => i.candidateSha === meta.knowledgeRevision);
  if (!issue) throw new Error(`no issue with candidate ${meta.knowledgeRevision}`);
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
    const issue = issueForEngineering(meta, store.issues());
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
    const issue = issueForVerification(meta, store.issues());
    const sha = issue.candidateSha!;
    const branch = branchForSha(sha, git('ls-remote', 'origin', 'refs/heads/sf/*'));
    const vitestVersion = JSON.parse(readFileSync('package.json', 'utf8')).devDependencies.vitest.replace(/^[^\d]*/, '');
    const { setupOutput: _setup, ...result } = await verifyCandidate({ repoUrl: git('remote', 'get-url', 'origin'), branch, sha, vitestVersion });
    writeReport(repoRoot(), { ...result, branch });
    const actions = onVerification({ issue, result, hypotheses: store.hypotheses(), knowledgeRevision: meta.knowledgeRevision });
    return { summary: verificationSummary(result), actions };
  },
};
