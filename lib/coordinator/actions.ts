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
  | { kind: 'reject'; subject: string; reason: string };
