// #10 Coordinator: deterministic next-task rules + admission policy. No LLM.
// Agents propose (hypotheses, critiques, diffs, test results); these rules decide.
import {
  Critique,
  EngineeringIssue,
  Hypothesis,
  VerificationResult,
  type AuthorizationRef,
  type Profile,
} from '../domain/schemas';
import { getTarget, type Target } from '../target';
import type { VerificationReport } from '../verification/verdict';
import type { Action, CreateTask } from './actions';

export const MAX_ATTEMPTS = 3;
export const MAX_DEPTH = 3; // agent-proposed task chains deeper than this are refused

/** Critic never reviews its own output. */
export function pickCritic(author: Profile): Profile {
  if (author === 'customer-critic-1') throw new Error('customer-critic-1 cannot critique its own hypothesis');
  return 'customer-critic-1';
}

/** Latest version of each hypothesis id. */
export function latestById(hypotheses: Hypothesis[]): Map<string, Hypothesis> {
  const out = new Map<string, Hypothesis>();
  for (const h of hypotheses) {
    const cur = out.get(h.id);
    if (!cur || h.version > cur.version) out.set(h.id, h);
  }
  return out;
}

// ---------- hypothesis -> critique ----------
export function onHypothesisGenerated(input: { taskId: string; hypothesis: Hypothesis; knowledgeRevision: string }): Action[] {
  const h = Hypothesis.parse(input.hypothesis);
  const critic = pickCritic(h.author);
  return [
    {
      kind: 'createTask',
      id: `critique:${h.id}:v${h.version}`,
      channel: 'customer-development',
      text: `Critique ${h.id} v${h.version}: ${h.claim}`,
      labels: { capability: 'customer-critique', step: 'critique' },
      needs: [input.taskId],
      forProfile: critic,
      meta: {
        domain: 'customer',
        taskType: 'CRITIQUE_HYPOTHESIS',
        capability: 'customer-critique',
        knowledgePaths: ['workspace/customer-development/'],
        knowledgeRevision: input.knowledgeRevision,
        authorizationRef: { hypothesisId: h.id, version: h.version },
        attempt: 0,
      },
    },
  ];
}

// ---------- admission policy ----------
export type Proposal = {
  id: string;
  type: 'FEATURE' | 'BUG';
  title: string;
  acceptanceCriteria: string[];
  authorizedBy?: AuthorizationRef;
  depth: number; // 0 = founder/human, +1 per agent hop
};

export type Admission = { admitted: true; issue: EngineeringIssue; actions: Action[] } | { admitted: false; reason: string; actions: Action[] };

export function admit(p: Proposal, ctx: { hypotheses: Hypothesis[]; knowledgeRevision: string }): Admission {
  const refuse = (reason: string): Admission => ({ admitted: false, reason, actions: [{ kind: 'reject', subject: p.id, reason }] });
  if (p.depth > MAX_DEPTH) return refuse(`depth ${p.depth} exceeds limit ${MAX_DEPTH}`);

  if (p.type === 'FEATURE') {
    // Features need customer evidence: a SUPPORTED, current hypothesis version.
    if (!p.authorizedBy) return refuse('unsupported feature: no authorizing hypothesis');
    const latest = latestById(ctx.hypotheses).get(p.authorizedBy.hypothesisId);
    if (!latest) return refuse(`unsupported feature: ${p.authorizedBy.hypothesisId} not found`);
    const cited = ctx.hypotheses.find((h) => h.id === p.authorizedBy!.hypothesisId && h.version === p.authorizedBy!.version);
    if (!cited || cited.status !== 'SUPPORTED') {
      return refuse(`unsupported feature: ${p.authorizedBy.hypothesisId} v${p.authorizedBy.version} is not SUPPORTED`);
    }
    if (latest.version > cited.version) {
      return refuse(`unsupported feature: ${cited.id} v${cited.version} superseded by v${latest.version}`);
    }
  }
  // Bugs do not need customer evidence.

  const issue = EngineeringIssue.parse({
    id: p.id,
    type: p.type,
    title: p.title,
    acceptanceCriteria: p.acceptanceCriteria,
    authorizedBy: p.authorizedBy,
    status: 'READY',
    attempt: 0,
  });
  return { admitted: true, issue, actions: [{ kind: 'upsertIssue', issue }, engineeringTask(issue, ctx.knowledgeRevision)] };
}

export function engineeringTask(issue: EngineeringIssue, knowledgeRevision: string): CreateTask {
  return {
    kind: 'createTask',
    id: `engineer:${issue.id}:a${issue.attempt}`,
    channel: 'product-development',
    text: `${issue.type} ${issue.id}: ${issue.title}\n\nAcceptance criteria:\n${issue.acceptanceCriteria.map((c) => `- ${c}`).join('\n')}`,
    labels: { capability: 'engineering', step: 'engineer' },
    forProfile: 'engineer-1',
    meta: {
      domain: 'engineering',
      taskType: issue.type === 'FEATURE' ? 'FEATURE' : 'BUG',
      capability: 'engineering',
      knowledgePaths: [getTarget().product_path],
      knowledgeRevision,
      authorizationRef: issue.authorizedBy,
      attempt: issue.attempt,
    },
  };
}

// ---------- critique -> issue / research request ----------
export function onCritique(input: {
  critique: Critique;
  hypothesis: Hypothesis;
  hypotheses: Hypothesis[];
  featureProposal?: Omit<Proposal, 'type' | 'authorizedBy'>;
  knowledgeRevision: string;
}): Action[] {
  const c = Critique.parse(input.critique);
  const h = Hypothesis.parse(input.hypothesis);
  if (c.critic === h.author) return [{ kind: 'reject', subject: `${h.id}@v${h.version}`, reason: 'critic cannot review its own output' }];
  if (c.hypothesisId !== h.id || c.hypothesisVersion !== h.version) {
    return [{ kind: 'reject', subject: `${h.id}@v${h.version}`, reason: 'critique does not match hypothesis version' }];
  }

  switch (c.verdict) {
    case 'SUPPORTED': {
      if (!input.featureProposal) return [];
      const supported = { ...h, status: 'SUPPORTED' as const };
      const hypotheses = [...input.hypotheses.filter((x) => !(x.id === h.id && x.version === h.version)), supported];
      return admit(
        { ...input.featureProposal, type: 'FEATURE', authorizedBy: { hypothesisId: h.id, version: h.version } },
        { hypotheses, knowledgeRevision: input.knowledgeRevision },
      ).actions;
    }
    case 'NEEDS_MORE_EVIDENCE':
      return [
        {
          kind: 'decisionRequest',
          id: `research:${h.id}:v${h.version}`,
          text: `Founder research request: ${h.id} v${h.version} needs more evidence. ${c.rationale}`,
          subject: { hypothesisId: h.id },
        },
      ];
    case 'CONTRADICTED':
    case 'REVISE':
      return []; // no new work; stale-authorization handling lives in #13
  }
}

// ---------- engineering -> verify ----------
/** Every changed path must sit under the target's product_path (no tests/, no traversal). */
export function outOfScopePaths(changedPaths: string[], target: Target = getTarget()): string[] {
  return changedPaths.filter((p) => {
    const norm = p.replace(/^\.\//, '');
    return !norm.startsWith(target.product_path) || norm.split('/').includes('..');
  });
}

export function onEngineeringResult(input: { issue: EngineeringIssue; sha: string; changedPaths: string[]; knowledgeRevision: string }): Action[] {
  const issue = EngineeringIssue.parse(input.issue);
  const bad = outOfScopePaths(input.changedPaths);
  if (input.changedPaths.length === 0) return retryOrDeadLetter(issue, 'candidate changed nothing', input.knowledgeRevision);
  if (bad.length) return retryOrDeadLetter(issue, `out-of-scope edit: ${bad.join(', ')}`, input.knowledgeRevision);

  const verifying = EngineeringIssue.parse({ ...issue, status: 'VERIFYING', candidateSha: input.sha });
  return [
    { kind: 'upsertIssue', issue: verifying },
    {
      kind: 'createTask',
      id: `verify:${issue.id}:${input.sha}`,
      channel: 'verification',
      text: `Verify ${issue.id} at ${input.sha} with trusted tests from main`,
      labels: { capability: 'verification', step: 'verify' },
      forProfile: 'verifier-1',
      meta: {
        domain: 'verification',
        taskType: 'VERIFY',
        capability: 'verification',
        knowledgePaths: [getTarget().acceptance_path],
        knowledgeRevision: input.sha,
        authorizationRef: issue.authorizedBy,
        attempt: issue.attempt,
      },
    },
  ];
}

function retryOrDeadLetter(issue: EngineeringIssue, reason: string, knowledgeRevision: string): Action[] {
  const next = issue.attempt + 1;
  if (next >= MAX_ATTEMPTS) {
    const dead = EngineeringIssue.parse({ ...issue, status: 'DEAD_LETTER', candidateSha: undefined, blockedReason: reason });
    return [
      { kind: 'reject', subject: issue.id, reason },
      { kind: 'upsertIssue', issue: dead },
      { kind: 'decisionRequest', id: `dead-letter:${issue.id}`, text: `${issue.id} failed ${MAX_ATTEMPTS} attempts: ${reason}`, subject: { issueId: issue.id } },
    ];
  }
  const retry = EngineeringIssue.parse({ ...issue, status: 'READY', attempt: next, candidateSha: undefined });
  return [{ kind: 'reject', subject: issue.id, reason }, { kind: 'upsertIssue', issue: retry }, engineeringTask(retry, knowledgeRevision)];
}

// ---------- verify -> approval / blocked ----------
export type Freshness = { fresh: true } | { fresh: false; reason: string };

/** A FEATURE is stale when a newer version of its hypothesis is CONTRADICTED or REVISE. */
export function authorizationFreshness(issue: EngineeringIssue, hypotheses: Hypothesis[]): Freshness {
  if (issue.type !== 'FEATURE' || !issue.authorizedBy) return { fresh: true };
  const { hypothesisId, version } = issue.authorizedBy;
  const latest = latestById(hypotheses).get(hypothesisId);
  // any judged newer version supersedes, whatever its verdict (README: Decisions)
  if (latest && latest.version > version && latest.status !== 'PROPOSED') {
    return { fresh: false, reason: `authorization stale: ${hypothesisId} v${version} superseded by v${latest.version}` };
  }
  return { fresh: true };
}

/**
 * `verdict` is the code-computed report from lib/verification/verdict.ts (#51). Without it only
 * the exit code is checked. With it, FAILED retries and INCOMPLETE goes to the founder.
 */
export function onVerification(input: {
  issue: EngineeringIssue;
  result: VerificationResult;
  verdict?: VerificationReport;
  hypotheses: Hypothesis[];
  knowledgeRevision: string;
}): Action[] {
  const issue = EngineeringIssue.parse(input.issue);
  const r = VerificationResult.parse(input.result);
  if (r.sha !== issue.candidateSha) return [{ kind: 'reject', subject: issue.id, reason: `result for ${r.sha} does not match candidate ${issue.candidateSha}` }];
  const v = input.verdict;
  if (v && (v.sha !== r.sha || v.exitCode !== r.exitCode)) return [{ kind: 'reject', subject: issue.id, reason: `verdict for ${v.sha} does not match result for ${r.sha}` }];
  if (r.exitCode !== 0 || v?.overall === 'FAILED') {
    const why = v?.reasons.length ? v.reasons.join('; ') : `exit ${r.exitCode}`;
    return retryOrDeadLetter(issue, `verification failed (${why})`, input.knowledgeRevision);
  }

  const f = authorizationFreshness(issue, input.hypotheses);
  if (!f.fresh) {
    return [
      { kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'BLOCKED', blockedReason: f.reason, blockedFrom: 'AWAITING_APPROVAL' }) },
      { kind: 'decisionRequest', id: `stale:${issue.id}:${r.sha}`, text: `${issue.id} passed tests but ${f.reason}. Re-authorize or reject?`, subject: { issueId: issue.id, hypothesisId: issue.authorizedBy?.hypothesisId } },
    ];
  }
  if (v?.overall === 'INCOMPLETE') {
    const reason = `verification incomplete: ${v.reasons.join('; ')}`;
    return [
      { kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'BLOCKED', blockedReason: reason, blockedFrom: 'AWAITING_APPROVAL' }) },
      { kind: 'decisionRequest', id: `incomplete:${issue.id}:${r.sha}`, text: `${issue.id} passed tests but ${reason}. Approve anyway or reject?`, subject: { issueId: issue.id } },
    ];
  }
  return [{ kind: 'upsertIssue', issue: EngineeringIssue.parse({ ...issue, status: 'AWAITING_APPROVAL' }) }];
}
