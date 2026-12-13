// #45 Auto-merger: a deterministic gate in front of the target's integration branch
// (`product` by default, never `main`). No LLM. A candidate merges only if every gate holds;
// a candidate that passed every test is still refused when its customer evidence changed.
import { EngineeringIssue, Hypothesis } from '../domain/schemas';
import { getTarget, type Target } from '../target';
import type { CriticReview, VerificationReport } from '../verification/verdict';
import type { Action } from './actions';
import { MAX_ATTEMPTS, authorizationFreshness, outOfScopePaths } from './rules';

export const GATES = ['fresh', 'critic', 'verified', 'scope', 'attempts'] as const;
export type Gate = (typeof GATES)[number];
export type GateResult = { gate: Gate; ok: boolean; reason: string };

/** App-level `state` label for the task (Board's reserved `board.` prefix is not used). */
export type MergeState = 'merged' | 'merge_refused_stale' | 'merge_refused';

export type MergeInput = {
  issue: EngineeringIssue;
  hypotheses: Hypothesis[];
  /** Code-computed verification report (#51) for the candidate. */
  verdict?: VerificationReport;
  /** Product critic (#52). Without one configured, the gate is skipped and says so. */
  critic: { required: boolean; review?: CriticReview };
  /** Changed files from `git diff`, never from the agent's own account. */
  changedPaths: string[];
  target?: Target;
};

export function mergeGates(input: MergeInput): GateResult[] {
  const issue = EngineeringIssue.parse(input.issue);
  const sha = issue.candidateSha;
  const target = input.target ?? getTarget();
  const short = sha?.slice(0, 7) ?? '(none)';

  const fresh = issue.type === 'FEATURE' && !issue.authorizedBy ? { fresh: false as const, reason: 'feature has no authorization' } : authorizationFreshness(issue, input.hypotheses);
  const review = input.critic.review;
  const critic: GateResult = !input.critic.required
    ? { gate: 'critic', ok: true, reason: 'skipped: no product critic configured' }
    : !review
      ? { gate: 'critic', ok: false, reason: `no product critic review for ${short}` }
      : review.sha !== sha
        ? { gate: 'critic', ok: false, reason: `critic reviewed ${review.sha.slice(0, 7)}, not ${short}` }
        : review.decision !== 'APPROVE'
          ? { gate: 'critic', ok: false, reason: `critic ${review.decision} for ${short}` }
          : { gate: 'critic', ok: true, reason: `critic APPROVE for ${short}` };

  const v = input.verdict;
  const verified: GateResult = !sha
    ? { gate: 'verified', ok: false, reason: 'no candidate sha' }
    : !v || v.sha !== sha
      ? { gate: 'verified', ok: false, reason: `no verification for ${short}` }
      : v.overall !== 'VERIFIED'
        ? { gate: 'verified', ok: false, reason: `verification ${v.overall} for ${short}${v.reasons.length ? `: ${v.reasons.join('; ')}` : ''}` }
        : { gate: 'verified', ok: true, reason: `sandbox VERIFIED ${short}` };

  const bad = outOfScopePaths(input.changedPaths, target);
  const scope: GateResult = !input.changedPaths.length
    ? { gate: 'scope', ok: false, reason: 'empty diff' }
    : bad.length
      ? { gate: 'scope', ok: false, reason: `outside ${target.product_path}: ${bad.join(', ')}` }
      : { gate: 'scope', ok: true, reason: `diff only in ${target.product_path}` };

  return [
    fresh.fresh
      ? { gate: 'fresh', ok: true, reason: issue.authorizedBy ? `${issue.authorizedBy.hypothesisId} v${issue.authorizedBy.version} is current` : 'no authorization needed' }
      : { gate: 'fresh', ok: false, reason: fresh.reason },
    critic,
    verified,
    scope,
    issue.attempt < MAX_ATTEMPTS
      ? { gate: 'attempts', ok: true, reason: `attempt ${issue.attempt + 1} of ${MAX_ATTEMPTS}` }
      : { gate: 'attempts', ok: false, reason: `attempt cap ${MAX_ATTEMPTS} reached` },
  ];
}

export type MergeDecision = { merge: boolean; state: MergeState; gates: GateResult[]; actions: Action[] };

/**
 * What to do with a candidate. On success the executor merges `issue.candidateSha` into the
 * integration branch and calls `onMerged`. On refusal every failed gate is in the reason,
 * and a founder decision is opened when a human call is needed.
 */
export function onMergeCheck(input: MergeInput): MergeDecision {
  const issue = EngineeringIssue.parse(input.issue);
  const target = input.target ?? getTarget();
  const gates = mergeGates({ ...input, target });
  const failed = gates.filter((g) => !g.ok);
  if (!failed.length) {
    return {
      merge: true,
      state: 'merged',
      gates,
      actions: [{ kind: 'mergeCandidate', issueId: issue.id, sha: issue.candidateSha!, into: target.integration_branch, gates }],
    };
  }

  const stale = failed.some((g) => g.gate === 'fresh');
  const reason = `merge refused: ${failed.map((g) => `${g.gate}: ${g.reason}`).join('; ')}`;
  const actions: Action[] = [
    { kind: 'reject', subject: issue.id, reason },
    { kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'BLOCKED', blockedReason: reason, blockedFrom: 'AWAITING_APPROVAL' }) },
  ];
  // a stale authorization or a failed check after verification needs the founder; nothing retries on its own
  actions.push({
    kind: 'decisionRequest',
    id: `merge-refused:${issue.id}:${issue.candidateSha ?? 'none'}`,
    text: `${issue.id} "${issue.title}" was not merged into ${target.integration_branch}. ${reason}.` +
      (stale ? ' The candidate passed its tests, but the customer evidence behind it changed. Re-authorize or reject?' : ' Approve anyway or reject?'),
    subject: { issueId: issue.id, hypothesisId: issue.authorizedBy?.hypothesisId },
  });
  return { merge: false, state: stale ? 'merge_refused_stale' : 'merge_refused', gates, actions };
}

/** After the executor merged: record the merge sha. Founder promotes the integration branch to main by hand. */
export function onMerged(input: { issue: EngineeringIssue; mergeSha: string; into: string }): Action[] {
  const issue = EngineeringIssue.parse(input.issue);
  return [{ kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'MERGED', mergedSha: input.mergeSha }) }];
}
