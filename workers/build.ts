// engineer-1 (#11) and verifier-1 (#12) as worker profiles. Each wraps one tested step and hands
// the result to the coordinator rules, which decide what comes next.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onMergeCheck } from '../lib/coordinator/merge';
import { strategyTasks } from '../lib/coordinator/strategy';
import { onEngineeringResult, onProductReview, onVerification, outOfScopePaths, revisionNotes } from '../lib/coordinator/rules';
import { ProductDecision, ProductReview } from '../lib/domain/schemas';
import { z } from 'zod';
import type { EngineeringIssue, SfTaskMeta } from '../lib/domain/schemas';
import { runEngineering } from '../lib/engineering/engineer';
import { getTarget, repoUrl } from '../lib/target';
import { buildPassed, buildTestLine, testBuild } from '../lib/verification/build-test';
import { buildPath, ideaOf, planOf, refOf } from '../lib/coordinator/ideas';
import { computeVerdict, trustedTestNames, type VerificationReport } from '../lib/verification/verdict';
import { verificationSummary, verifyCandidate, writeReport } from '../lib/verification/verify';
import { extractJson, type Ask } from './droid';
import { loadPrompt } from '../lib/prompts';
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

export function issueForReview(meta: SfTaskMeta, issues: EngineeringIssue[]): EngineeringIssue {
  const issue = issues.find((i) => i.status === 'REVIEWING' && i.candidateSha === meta.knowledgeRevision);
  if (!issue) throw new Error(`no issue under review with candidate ${meta.knowledgeRevision}`);
  return issue;
}

export function issueForVerification(meta: SfTaskMeta, issues: EngineeringIssue[]): EngineeringIssue {
  const issue = issues.find((i) => i.candidateSha === meta.knowledgeRevision);
  if (!issue) throw new Error(`no issue with candidate ${meta.knowledgeRevision}`);
  return issue;
}

export function engineeringPrompt(issue: EngineeringIssue): string {
  return loadPrompt('engineer-1', {
    issue_type: issue.type.toLowerCase(),
    title: issue.title,
    criteria: issue.acceptanceCriteria.map((c) => `- ${c}`).join('\n'),
    revision_notes: revisionNotes(issue),
    permitted_paths: getTarget().product_path,
  });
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

/** #76 the first version of an idea, built from product's plan */
export function ideaBuildPrompt(idea: string, plan: string): string {
  return `You are the engineer on a new startup. Build the first working version of this product in the current folder.
The founder's idea: ${idea}
Product's plan, based on what customer development learned: ${plan}

Rules:
- Work only in the current folder. Create it from scratch: README.md (what it is, who it is for, how to run it), the code, and at least one test.
- Use only Node's standard library and plain HTML, CSS and JavaScript. No npm dependencies, no network calls, no secrets.
- Keep it small and runnable: "node --test" must pass, and the README says how to open or run the app.
- Do not commit or push. Do not touch anything outside the current folder.`;
}

/** GitHub's view of every line a candidate changed */
export const compareUrl = (branch: string) => `https://github.com/${getTarget().repo}/compare/main...${branch}`;

export const ideaBuilder: Worker = {
  name: 'engineer-1',
  channel: 'product-development',
  capability: 'idea-build',
  async run({ taskId, text, step, stage }) {
    const ref = refOf(text);
    const plan = planOf(text);
    if (!plan) throw new Error('build task has no plan');
    stage(1);
    step(`Building in ${buildPath(ref)} on its own branch`);
    stage(2);
    const r = await runEngineering({ repoRoot: repoRoot(), taskId, prompt: ideaBuildPrompt(ideaOf(text), plan), productPath: buildPath(ref) });
    if (!r.ok) throw new Error(r.reason);
    stage(3);
    r.changedPaths.slice(0, 8).forEach((p) => step(`wrote ${p}`));
    stage(4);
    step('Running its tests in a Vercel Sandbox');
    const t = await testBuild({ repoUrl: repoUrl(getTarget()), branch: r.branch, dir: buildPath(ref).replace(/\/$/, '') });
    const built = `Built the first version: ${r.changedPaths.length} files in ${buildPath(ref)} on ${r.branch} @ ${r.sha.slice(0, 7)}. ${buildTestLine(t)} See every line: ${compareUrl(r.branch)}`;
    // a build whose tests fail or never ran is not done: it fails, so it lands in "Needs you"
    if (!buildPassed(t)) throw new Error(`${built}\n\n${t.output.slice(-1500)}`);
    return { summary: built, actions: [] };
  },
};

/** Test names in the trusted acceptance tests of this checkout (the worker runs on main). */
export function trustedTests(root: string): string[] {
  const dir = join(root, getTarget().acceptance_path);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.test.ts'))
    .flatMap((f) => trustedTestNames(readFileSync(join(dir, f), 'utf8')));
}

// #51: the model only maps criteria to test names and writes the founder summary. Its reply is
// untrusted input to computeVerdict, which alone decides `overall`.
export async function mapCriteria(ask: Ask, issue: EngineeringIssue, tests: string[], output: string): Promise<unknown> {
  const reply = await ask(loadPrompt('verifier-1', {
    criteria: issue.acceptanceCriteria.map((c) => `- ${c}`).join('\n'),
    tests: tests.map((t) => `- ${t}`).join('\n'),
    output: output.slice(-4000),
  }));
  try {
    return extractJson(reply);
  } catch {
    return undefined; // computeVerdict treats a missing mapping as INCOMPLETE
  }
}

export const verifier: Worker = {
  name: 'verifier-1',
  channel: 'verification',
  capability: 'verification',
  async run({ meta, ask }) {
    const issue = issueForVerification(meta, store.issues());
    const sha = issue.candidateSha!;
    const branch = branchForSha(sha, git('ls-remote', 'origin', 'refs/heads/sf/*'));
    const vitestVersion = JSON.parse(readFileSync('package.json', 'utf8')).devDependencies.vitest.replace(/^[^\d]*/, '');
    const { setupOutput: _setup, ...result } = await verifyCandidate({ repoUrl: git('remote', 'get-url', 'origin'), branch, sha, vitestVersion });
    const tests = trustedTests(repoRoot());
    const verdict: VerificationReport = computeVerdict({
      result,
      acceptanceCriteria: issue.acceptanceCriteria,
      trustedTests: tests,
      mapping: await mapCriteria(ask, issue, tests, result.output),
      critic: { required: true, review: criticReview(sha) },
    });
    writeReport(repoRoot(), { ...result, branch, verdict });
    const actions = onVerification({ issue, result, verdict, hypotheses: store.hypotheses(), knowledgeRevision: meta.knowledgeRevision });
    actions.push(...strategyTasks(actions, meta.knowledgeRevision)); // #42
    let summary = verificationSummary(result, verdict);

    // #45: a verified, fresh candidate goes straight to the deterministic merge gate
    const approved = actions.find((a) => a.kind === 'upsertIssue' && a.issue.status === 'AWAITING_APPROVAL');
    if (approved?.kind !== 'upsertIssue') return { summary, actions };
    git('fetch', '-q', 'origin', 'main', `refs/heads/${branch}`);
    const changedPaths = git('diff', '--name-only', git('merge-base', 'origin/main', sha), sha).split('\n').filter(Boolean);
    const merge = onMergeCheck({ issue: approved.issue, hypotheses: store.hypotheses(), verdict, critic: { required: true, review: criticReview(sha) }, changedPaths });
    summary += `\n\nmerge gate → ${merge.state}\n${merge.gates.map((g) => `${g.ok ? '✓' : '✗'} ${g.gate}: ${g.reason}`).join('\n')}`;
    return { summary, actions: [...actions, ...merge.actions], state: merge.state };
  },
};

// ---------- #52 product critic ----------
const criticReview = (sha: string) => {
  const r = store.reviewFor(sha);
  return r ? { sha: r.sha, decision: r.decision } : undefined;
};

/** What the model may say. Everything else (issue, sha, critic, code-found scope violations) is set in code. */
export const CriticReply = z.object({
  decision: ProductDecision,
  criteria: z.array(z.object({ criterion: z.string(), met: z.boolean(), note: z.string().default('') })),
  scopeViolations: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
});

export function productCritiquePrompt(issue: EngineeringIssue, diff: string, permittedPaths: string): string {
  return loadPrompt('product-critic-1', {
    issue_id: issue.id,
    title: issue.title,
    criteria: issue.acceptanceCriteria.map((c) => `- ${c}`).join('\n'),
    permitted_paths: permittedPaths,
    diff: diff.length > 30_000 ? diff.slice(0, 30_000) + '\n…(truncated)' : diff,
  });
}

/** Builds the review from the model's reply; criteria always come from the issue record. */
export function buildReview(issue: EngineeringIssue, sha: string, reply: unknown, changedPaths: string[]): ProductReview {
  const r = CriticReply.parse(reply);
  const criteria = issue.acceptanceCriteria.map((criterion) => {
    const c = r.criteria.find((x) => x.criterion.trim() === criterion.trim());
    return { criterion, met: c?.met ?? false, note: c ? c.note : 'not assessed by the critic' };
  });
  const scope = [...new Set([...outOfScopePaths(changedPaths), ...r.scopeViolations])];
  // the model can't approve past an unmet criterion or a scope violation
  const decision = r.decision === 'APPROVE' && (criteria.some((c) => !c.met) || scope.length) ? 'REQUEST_CHANGES' : r.decision;
  return ProductReview.parse({ issueId: issue.id, sha, decision, criteria, scopeViolations: scope, risks: r.risks, critic: 'product-critic-1' });
}

export const productCritic: Worker = {
  name: 'product-critic-1',
  channel: 'product-development',
  capability: 'product-critique',
  async run({ meta, ask, stage }) {
    const issue = issueForReview(meta, store.issues());
    const sha = issue.candidateSha!;
    const branch = branchForSha(sha, git('ls-remote', 'origin', 'refs/heads/sf/*'));
    git('fetch', '-q', 'origin', 'main', `refs/heads/${branch}`);
    const base = git('merge-base', 'origin/main', sha);
    const changedPaths = git('diff', '--name-only', base, sha).split('\n').filter(Boolean);
    const diff = git('diff', base, sha);
    stage(1);
    const reply = await ask(productCritiquePrompt(issue, diff, getTarget().product_path));
    stage(2);
    const review = buildReview(issue, sha, extractJson(reply), changedPaths);
    store.saveReview(review);
    const met = review.criteria.filter((c) => c.met).length;
    const summary = [
      `${review.decision} ${sha.slice(0, 7)} for ${issue.id}: ${met}/${review.criteria.length} criteria met`,
      ...review.criteria.map((c) => `${c.met ? '✓' : '✗'} ${c.criterion}${c.note ? ` (${c.note})` : ''}`),
      ...review.scopeViolations.map((v) => `scope: ${v}`),
      ...review.risks.map((v) => `risk: ${v}`),
    ].join('\n');
    return { summary, actions: onProductReview({ issue, review, knowledgeRevision: meta.knowledgeRevision }) };
  },
};
