// #13 Stale authorization: once a newer version of a hypothesis has been judged, every FEATURE
// authorized by an older version is blocked for the founder to re-authorize or reject, even
// candidates whose tests already passed. The verdict on the newer version does not matter: v2 can
// be SUPPORTED and still be a different claim than the v1 the feature was built for. Unrelated work
// is untouched.
import { EngineeringIssue, Hypothesis, type IssueStatus } from '../domain/schemas';
import type { Action } from './actions';
import { latestById } from './rules';

/** A newer version invalidates older authorizations once its critique is in (not while PROPOSED). */
export const supersedes = (newer: Hypothesis) => newer.status !== 'PROPOSED';
/** Already finished or already parked: nothing to block. */
const SETTLED = new Set<IssueStatus>(['REJECTED', 'DEAD_LETTER', 'APPROVED', 'BLOCKED', 'MERGED']);

export function staleReason(hypothesisId: string, oldVersion: number, newVersion: number) {
  return `authorization stale: ${hypothesisId} v${oldVersion} superseded by v${newVersion}`;
}

/** Issues whose authorization the newer hypothesis version invalidates. */
export function findStaleIssues(newer: Hypothesis, issues: EngineeringIssue[]): EngineeringIssue[] {
  if (!supersedes(newer)) return [];
  return issues.filter(
    (i) =>
      i.type === 'FEATURE' &&
      i.authorizedBy?.hypothesisId === newer.id &&
      i.authorizedBy.version < newer.version &&
      !SETTLED.has(i.status),
  );
}

/**
 * Run when a hypothesis gets a new version (after its critique).
 * `openTaskIds` maps issue id -> that issue's open Board task ids (engineering/verify).
 */
export function onHypothesisSuperseded(input: {
  newer: Hypothesis;
  issues: EngineeringIssue[];
  openTaskIds: Record<string, string[]>;
}): Action[] {
  const newer = Hypothesis.parse(input.newer);
  const actions: Action[] = [];
  for (const issue of findStaleIssues(newer, input.issues.map((i) => EngineeringIssue.parse(i)))) {
    const reason = staleReason(newer.id, issue.authorizedBy!.version, newer.version);
    for (const taskId of input.openTaskIds[issue.id] ?? []) actions.push({ kind: 'blockTask', taskId, reason });
    actions.push({
      kind: 'upsertIssue',
      issue: EngineeringIssue.parse({ ...issue, status: 'BLOCKED', blockedReason: reason, blockedFrom: issue.status }),
    });
    actions.push({
      kind: 'decisionRequest',
      id: `stale:${issue.id}:${newer.id}:v${newer.version}`,
      text:
        `${issue.id} "${issue.title}" was authorized by ${newer.id} v${issue.authorizedBy!.version}, ` +
        `but new evidence produced v${newer.version} (judged ${newer.status})` +
        (issue.status === 'AWAITING_APPROVAL' ? ' (its candidate already passed tests)' : '') +
        `. Approve to re-authorize at v${newer.version}, or reject.`,
      subject: { issueId: issue.id, hypothesisId: newer.id },
    });
  }
  return actions;
}

/** Founder answers a stale-authorization decision. */
export function onFounderDecision(input: {
  issue: EngineeringIssue;
  decision: 'approve' | 'reject';
  hypotheses: Hypothesis[];
  openTaskIds: string[];
  note?: string;
}): Action[] {
  const issue = EngineeringIssue.parse(input.issue);
  if (issue.status !== 'BLOCKED') return [{ kind: 'reject', subject: issue.id, reason: `not blocked (status ${issue.status})` }];

  if (input.decision === 'reject') {
    const reason = `founder rejected: ${input.note ?? issue.blockedReason ?? 'stale authorization'}`;
    return [
      ...input.openTaskIds.map((taskId): Action => ({ kind: 'cancelTask', taskId, reason })),
      { kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'REJECTED', blockedFrom: undefined, blockedReason: reason }) },
    ];
  }

  const hid = issue.authorizedBy?.hypothesisId;
  const latest = hid ? latestById(input.hypotheses).get(hid) : undefined;
  if (!issue.authorizedBy || !latest) return [{ kind: 'reject', subject: issue.id, reason: 'no hypothesis to re-authorize against' }];
  return [
    ...input.openTaskIds.map((taskId): Action => ({ kind: 'unblockTask', taskId })),
    {
      kind: 'upsertIssue',
      issue: EngineeringIssue.parse({
        ...issue,
        authorizedBy: { hypothesisId: latest.id, version: latest.version },
        status: issue.blockedFrom ?? 'READY',
        blockedFrom: undefined,
        blockedReason: undefined,
      }),
    },
  ];
}
