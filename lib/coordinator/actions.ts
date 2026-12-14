// What the coordinator decides. Pure data: a separate executor applies these to
// Board/git, so every rule is unit-testable without network access.
import type { Channel, EngineeringIssue, Profile, SfTaskMeta } from '../domain/schemas';

export type CreateTask = {
  kind: 'createTask';
  /** Deterministic idempotency key: re-running a rule never duplicates work. */
  id: string;
  channel: Channel;
  text: string;
  labels: { capability: string; step: string };
  needs?: string[];
  forProfile?: Profile;
  meta: SfTaskMeta;
};

export type Action =
  | CreateTask
  | { kind: 'upsertIssue'; issue: EngineeringIssue }
  | { kind: 'blockTask'; taskId: string; reason: string }
  | { kind: 'unblockTask'; taskId: string }
  | { kind: 'cancelTask'; taskId: string; reason: string }
  | { kind: 'decisionRequest'; id: string; text: string; subject: { issueId?: string; hypothesisId?: string } }
  | { kind: 'reject'; subject: string; reason: string }
  /** #68: a near-duplicate proposal is merged into an open task as a note instead of becoming a task */
  | { kind: 'noteOnTask'; taskId: string; text: string }
  /** #45: every gate passed; the executor merges `sha` into `into` (never main) and records the merge sha. */
  | { kind: 'mergeCandidate'; issueId: string; sha: string; into: string; gates: { gate: string; ok: boolean; reason: string }[] };
