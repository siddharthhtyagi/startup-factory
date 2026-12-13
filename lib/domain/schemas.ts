// #8 Domain schemas. Single source of truth for every record the coordinator,
// workers and dashboard exchange. Agents propose these; the coordinator validates.
import { z } from 'zod';

/** Executable task types in the MVP; the rest exist as enum values only (MVP cut). */
export const TaskType = z.enum([
  'GENERATE_HYPOTHESIS',
  'CRITIQUE_HYPOTHESIS',
  'FEATURE',
  'VERIFY',
  'CRITIQUE_CANDIDATE', // #52 product critic reviews an engineer's candidate
  // not executed in the MVP:
  'BUG',
  'CUSTOMER_RESEARCH',
  'PRODUCT_CRITIQUE',
  'STRATEGY_EVALUATION',
]);
export type TaskType = z.infer<typeof TaskType>;
export const EXECUTABLE_TASK_TYPES = ['GENERATE_HYPOTHESIS', 'CRITIQUE_HYPOTHESIS', 'FEATURE', 'VERIFY', 'CRITIQUE_CANDIDATE'] as const;

export const Channel = z.enum(['customer-development', 'product-development', 'verification', 'decisions']);
export type Channel = z.infer<typeof Channel>;

export const Profile = z.enum(['researcher-1', 'customer-critic-1', 'engineer-1', 'verifier-1', 'product-critic-1', 'strategist-1']);
export type Profile = z.infer<typeof Profile>;

const HypothesisId = z.string().regex(/^H-\d+$/, 'hypothesis ids look like H-1');
const Version = z.number().int().min(1);
const IsoDate = z.string().datetime({ offset: true });
const GitSha = z.string().regex(/^[0-9a-f]{40}$/, 'full 40-char git sha');

export const Evidence = z.object({
  id: z.string().regex(/^E-[\w-]+$/),
  source: z.string().min(1),
  segment: z.string().min(1),
  collected: z.string().min(1), // YAML front matter date; free-form ISO date
  synthetic: z.boolean(),
  text: z.string().min(1),
});
export type Evidence = z.infer<typeof Evidence>;

export const CritiqueVerdict = z.enum(['SUPPORTED', 'NEEDS_MORE_EVIDENCE', 'CONTRADICTED', 'REVISE']);
export type CritiqueVerdict = z.infer<typeof CritiqueVerdict>;

export const HypothesisStatus = z.enum(['PROPOSED', ...CritiqueVerdict.options]);
export type HypothesisStatus = z.infer<typeof HypothesisStatus>;

export const Hypothesis = z.object({
  id: HypothesisId,
  version: Version,
  claim: z.string().min(1),
  segment: z.string().min(1),
  supportingEvidenceIds: z.array(z.string()),
  contradictingEvidenceIds: z.array(z.string()),
  status: HypothesisStatus,
  author: Profile,
});
export type Hypothesis = z.infer<typeof Hypothesis>;

export const Critique = z.object({
  hypothesisId: HypothesisId,
  hypothesisVersion: Version,
  verdict: CritiqueVerdict,
  rationale: z.string().min(1),
  critic: Profile,
});
export type Critique = z.infer<typeof Critique>;

export const AuthorizationRef = z.object({ hypothesisId: HypothesisId, version: Version });
export type AuthorizationRef = z.infer<typeof AuthorizationRef>;

export const IssueStatus = z.enum([
  'READY', // admitted, waiting for an engineer
  'ENGINEERING',
  'REVIEWING', // #52 product critic is reviewing the candidate
  'VERIFYING',
  'AWAITING_APPROVAL', // verified and fresh: founder approves the merge
  'BLOCKED', // e.g. authorization stale
  'REJECTED',
  'DEAD_LETTER',
  'APPROVED',
  'MERGED', // passed the auto-merge gate (#45) into the target's integration branch, never main
]);
export type IssueStatus = z.infer<typeof IssueStatus>;

/** One failed review or verification cycle. Crash retries (claim.fail) never land here. */
export const AttemptRecord = z.object({
  attempt: z.number().int().min(0),
  sha: GitSha.optional(),
  kind: z.enum(['review', 'verification', 'scope']),
  reason: z.string().min(1),
  findings: z.array(z.string()).default([]),
});
export type AttemptRecord = z.infer<typeof AttemptRecord>;

export const EngineeringIssue = z
  .object({
    id: z.string().regex(/^I-\d+$/),
    type: z.enum(['FEATURE', 'BUG']),
    title: z.string().min(1),
    acceptanceCriteria: z.array(z.string().min(1)).min(1),
    authorizedBy: AuthorizationRef.optional(),
    status: IssueStatus,
    attempt: z.number().int().min(0),
    candidateSha: GitSha.optional(),
    blockedReason: z.string().optional(),
    /** Status before a BLOCK, restored when the founder re-authorizes. */
    blockedFrom: IssueStatus.optional(),
    /** Merge commit on the integration branch (#45). */
    mergedSha: GitSha.optional(),
    /** Failed review/verification cycles, oldest first (#52 dead letter shows them). */
    history: z.array(AttemptRecord).optional(),
  })
  .superRefine((issue, ctx) => {
    if (issue.type === 'FEATURE' && !issue.authorizedBy) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['authorizedBy'], message: 'FEATURE issues must record authorizedBy' });
    }
  });
export type EngineeringIssue = z.infer<typeof EngineeringIssue>;

export const ProductDecision = z.enum(['APPROVE', 'REQUEST_CHANGES', 'REJECT']);
export type ProductDecision = z.infer<typeof ProductDecision>;

/** #52 product critic's review of one exact candidate sha. */
export const ProductReview = z.object({
  issueId: z.string().regex(/^I-\d+$/),
  sha: GitSha,
  decision: ProductDecision,
  criteria: z.array(z.object({ criterion: z.string().min(1), met: z.boolean(), note: z.string().default('') })),
  scopeViolations: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
  critic: Profile,
});
export type ProductReview = z.infer<typeof ProductReview>;

export const VerificationResult = z.object({
  sha: GitSha,
  command: z.string().min(1),
  exitCode: z.number().int(),
  output: z.string(),
  timestamp: IsoDate,
});
export type VerificationResult = z.infer<typeof VerificationResult>;

/** Structured metadata posted on every Board task as block('sf-task@1', …). */
export const SfTaskMeta = z.object({
  domain: z.enum(['customer', 'product', 'engineering', 'verification']),
  taskType: TaskType,
  capability: z.string().min(1),
  knowledgePaths: z.array(z.string()),
  knowledgeRevision: z.string().min(1), // git sha or ref the worker must read
  authorizationRef: AuthorizationRef.optional(),
  attempt: z.number().int().min(0),
});
export type SfTaskMeta = z.infer<typeof SfTaskMeta>;

/** #42 strategist-1's recommendation when a hypothesis is superseded. Advice only: the founder decides. */
export const StrategyRecommendation = z.object({
  recommendation: z.enum(['PERSEVERE', 'INVESTIGATE', 'ADJUST_ROADMAP', 'PROPOSE_PIVOT']),
  rationale: z.string().min(1),
  supportingEvidenceIds: z.array(z.string().regex(/^E-[\w-]+$/)),
  contradictingEvidenceIds: z.array(z.string().regex(/^E-[\w-]+$/)),
  alternatives: z.array(z.string().min(1)).max(4),
  affectedIssues: z.array(z.string().regex(/^I-\d+$/)),
  nextExperiment: z.string().min(1),
});
export type StrategyRecommendation = z.infer<typeof StrategyRecommendation>;
