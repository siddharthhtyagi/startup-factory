// #65 Scheduled sweeps. Board's `schedule` posts a labelled message (`sweep: <kind>`) on a timer;
// a worker answers each one by running the matching sweep below. Every sweep is deterministic: it
// reads the knowledge base and the Board and returns a summary plus coordinator actions, and the
// actions go through the same executor (and budget guard) as everything else. No LLM decides here.
import type { Channel, EngineeringIssue, Evidence, Hypothesis } from '../domain/schemas';
import type { Action, CreateTask } from './actions';
import { independentSources, MIN_INDEPENDENT_SOURCES } from './evidence';
import { onHypothesisSuperseded, supersedes } from './stale';

export const SWEEP_KINDS = ['stale-work', 'strategy-review', 'evidence', 'lease'] as const;
export type SweepKind = (typeof SWEEP_KINDS)[number];

/** Default cadence and where each sweep's message is posted. */
export const SWEEPS: Record<SweepKind, { every: string; channel: Channel; title: string }> = {
  'stale-work': { every: '1h', channel: 'verification', title: 'Stale-work sweep: recheck authorization of every open candidate' },
  'strategy-review': { every: '1d', channel: 'decisions', title: 'Daily strategy review: is each SUPPORTED hypothesis still supported?' },
  evidence: { every: '7d', channel: 'customer-development', title: 'Weekly evidence sweep: look for evidence no hypothesis has weighed yet' },
  lease: { every: '1h', channel: 'verification', title: 'Lease sweep: tasks whose claims keep expiring' },
};

export const SWEEP_LABEL = 'sweep';
export const isSweepKind = (k: string | undefined): k is SweepKind => !!k && (SWEEP_KINDS as readonly string[]).includes(k);

export type SweepResult = { summary: string; actions: Action[] };

/** Latest version per hypothesis id that has been judged (a PROPOSED version invalidates nothing yet). */
export function latestJudged(hypotheses: Hypothesis[]): Hypothesis[] {
  const out = new Map<string, Hypothesis>();
  for (const h of hypotheses) {
    if (!supersedes(h)) continue;
    const cur = out.get(h.id);
    if (!cur || h.version > cur.version) out.set(h.id, h);
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Stale-work sweep: the same rule that runs when a critique lands, re-run over every hypothesis.
 * Catches a version that changed while no worker was watching (edited overnight, critique applied
 * by another machine). Idempotent: blocked issues are settled, and decision ids are deterministic.
 */
export function staleWorkSweep(input: { hypotheses: Hypothesis[]; issues: EngineeringIssue[]; openTaskIds: Record<string, string[]> }): SweepResult {
  const actions: Action[] = [];
  let issues = input.issues;
  for (const newer of latestJudged(input.hypotheses)) {
    const found = onHypothesisSuperseded({ newer, issues, openTaskIds: input.openTaskIds });
    actions.push(...found);
    // an issue blocked by one hypothesis is not blocked again by another in the same sweep
    const blocked = new Set(found.flatMap((a) => (a.kind === 'upsertIssue' ? [a.issue.id] : [])));
    issues = issues.filter((i) => !blocked.has(i.id));
  }
  const n = actions.filter((a) => a.kind === 'upsertIssue').length;
  const open = input.issues.filter((i) => i.type === 'FEATURE' && !['REJECTED', 'DEAD_LETTER', 'BLOCKED', 'MERGED'].includes(i.status)).length;
  return {
    summary: n ? `stale-work sweep: blocked ${n} of ${open} open candidate(s) whose hypothesis changed` : `stale-work sweep: all ${open} open candidate(s) still authorized`,
    actions,
  };
}

const norm = (s: string) => s.trim().toLowerCase();

/** Evidence that no latest hypothesis version cites, supporting or contradicting. */
export function unweighedEvidence(hypotheses: Hypothesis[], evidence: Evidence[]): Evidence[] {
  const cited = new Set(latestJudged(hypotheses).flatMap((h) => [...h.supportingEvidenceIds, ...h.contradictingEvidenceIds]));
  for (const h of hypotheses) if (!supersedes(h)) for (const id of [...h.supportingEvidenceIds, ...h.contradictingEvidenceIds]) cited.add(id);
  return evidence.filter((e) => !cited.has(e.id));
}

/**
 * Daily strategy review. For each SUPPORTED hypothesis: does it still have enough independent
 * sources, and has evidence from its segment arrived that it hasn't weighed? A flagged hypothesis
 * becomes one founder decision per (version, evidence set), so the same finding is never asked twice.
 */
export function strategyReview(input: { hypotheses: Hypothesis[]; evidence: Evidence[] }): SweepResult {
  const byId = new Map(input.evidence.map((e) => [e.id, e]));
  const unweighed = unweighedEvidence(input.hypotheses, input.evidence);
  const lines: string[] = [];
  const actions: Action[] = [];
  const supported = latestJudged(input.hypotheses).filter((h) => h.status === 'SUPPORTED');
  for (const h of supported) {
    const sources = independentSources(h.supportingEvidenceIds.flatMap((id) => byId.get(id) ?? []));
    const fresh = unweighed.filter((e) => norm(e.segment) === norm(h.segment)).map((e) => e.id).sort();
    const flags: string[] = [];
    if (sources < MIN_INDEPENDENT_SOURCES) flags.push(`only ${sources} independent source${sources === 1 ? '' : 's'} (needs ${MIN_INDEPENDENT_SOURCES})`);
    if (fresh.length) flags.push(`not yet weighed: ${fresh.join(', ')}`);
    lines.push(`${h.id} v${h.version}: ${flags.length ? flags.join('; ') : `still supported (${sources} independent sources)`}`);
    if (flags.length)
      actions.push({
        kind: 'decisionRequest',
        id: `review:${h.id}:v${h.version}:${fresh.join('+') || 'sources'}`,
        text: `Daily review: ${h.id} v${h.version} "${h.claim}" ${flags.join('; ')}. Approve to request a revision, or reject to keep v${h.version}.`,
        subject: { hypothesisId: h.id },
      });
  }
  const summary = supported.length ? `strategy review of ${supported.length} SUPPORTED hypothes${supported.length === 1 ? 'is' : 'es'}:\n${lines.join('\n')}` : 'strategy review: no SUPPORTED hypotheses';
  return { summary, actions };
}

/**
 * Weekly evidence sweep: unweighed evidence asks the researcher for a new version of the hypothesis
 * in the same segment, or for a new hypothesis when none matches. The task id is keyed by the
 * evidence set, so rerunning the sweep with nothing new creates nothing.
 */
export function evidenceSweep(input: { hypotheses: Hypothesis[]; evidence: Evidence[]; revision: string }): SweepResult {
  const unweighed = unweighedEvidence(input.hypotheses, input.evidence);
  const latest = latestJudged(input.hypotheses);
  const actions: CreateTask[] = [];
  const bySegment = new Map<string, Evidence[]>();
  for (const e of unweighed) bySegment.set(norm(e.segment), [...(bySegment.get(norm(e.segment)) ?? []), e]);
  for (const [segment, records] of bySegment) {
    const ids = records.map((e) => e.id).sort();
    const target = latest.find((h) => norm(h.segment) === segment);
    actions.push({
      kind: 'createTask',
      id: target ? `research:${target.id}:v${target.version + 1}:sweep:${ids.join('+')}` : `research:new:sweep:${ids.join('+')}`,
      channel: 'customer-development',
      text: target
        ? `Revise ${target.id} v${target.version} against new evidence ${ids.join(', ')}`
        : `Generate a hypothesis from new evidence ${ids.join(', ')} (segment: ${records[0]!.segment})`,
      labels: { capability: 'customer-research', step: 'hypothesis' },
      meta: {
        domain: 'customer',
        taskType: 'GENERATE_HYPOTHESIS',
        capability: 'customer-research',
        knowledgePaths: ['workspace/customer-development/'],
        knowledgeRevision: input.revision,
        ...(target ? { authorizationRef: { hypothesisId: target.id, version: target.version } } : {}),
        attempt: 0,
      },
    });
  }
  return {
    summary: unweighed.length ? `evidence sweep: ${unweighed.length} record(s) not yet weighed, ${actions.length} research task(s) requested` : 'evidence sweep: every evidence record is weighed by a current hypothesis',
    actions,
  };
}

export type LeaseTask = { id: string; text: string; epoch: number; state: string; claim: { actor: string; until: string } | null };
export const MAX_CLAIMS = 3;

/** Lease sweep: open tasks claimed at least MAX_CLAIMS times whose current claim has lapsed or is gone. Report only. */
export function leaseSweep(tasks: LeaseTask[], now: Date, maxClaims = MAX_CLAIMS): SweepResult {
  const stuck = tasks.filter(
    (t) => !['completed', 'cancelled', 'failed'].includes(t.state) && t.epoch >= maxClaims && (!t.claim || new Date(t.claim.until) <= now),
  );
  const lines = stuck.map((t) => `${t.id} claimed ${t.epoch}x, last by ${t.claim?.actor ?? 'nobody'}: ${t.text.split('\n')[0]!.slice(0, 80)}`);
  return { summary: stuck.length ? `lease sweep: ${stuck.length} task(s) keep losing their lease:\n${lines.join('\n')}` : 'lease sweep: no task is stuck on expiring leases', actions: [] };
}
