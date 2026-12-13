/**
 * #51 The verification verdict is computed here, in code. A model never decides whether
 * tests passed: at most it maps acceptance criteria to trusted test names and writes
 * `summary_for_founder`. Nothing it returns can change `overall`.
 */
import { z } from 'zod';
import { VerificationResult } from '../domain/schemas';

export const Overall = z.enum(['VERIFIED', 'FAILED', 'INCOMPLETE']);
export type Overall = z.infer<typeof Overall>;

export const CriticDecision = z.enum(['APPROVE', 'REQUEST_CHANGES', 'REJECT']);
export const CriticReview = z.object({ sha: z.string(), decision: CriticDecision });
export type CriticReview = z.infer<typeof CriticReview>;

/**
 * The only thing a model may contribute. Unknown keys (e.g. a model's own "overall": "PASS")
 * are stripped by zod, so they can't leak into the report.
 */
export const CriterionMapping = z.object({
  criteria: z.array(z.object({ criterion: z.string(), tests: z.array(z.string()) })),
  summary_for_founder: z.string().default(''),
});
export type CriterionMapping = z.infer<typeof CriterionMapping>;

export type CriterionCheck = { criterion: string; tests: string[]; mapped: boolean };

export type VerificationReport = {
  sha: string;
  overall: Overall;
  /** Technical verification is not customer demand: always PENDING here. */
  customer_validation: 'PENDING';
  exitCode: number;
  criteria: CriterionCheck[];
  reasons: string[];
  summary_for_founder: string;
};

/** Test names declared in a trusted test file: it('…') / test('…'). */
export function trustedTestNames(source: string): string[] {
  const out: string[] = [];
  const re = /\b(?:it|test)(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  for (const m of source.matchAll(re)) out.push(m[2].replace(/\\(.)/g, '$1'));
  return out;
}

export function computeVerdict(input: {
  result: VerificationResult;
  /** From the issue record, never from the generator's summary. */
  acceptanceCriteria: string[];
  /** Test names that exist in the trusted tests from main. */
  trustedTests: string[];
  /** Model output, untrusted. Missing or invalid means nothing is mapped. */
  mapping?: unknown;
  critic: { required: boolean; review?: CriticReview };
}): VerificationReport {
  const r = VerificationResult.parse(input.result);
  const parsed = CriterionMapping.safeParse(input.mapping);
  const mapping = parsed.success ? parsed.data : { criteria: [], summary_for_founder: '' };
  const trusted = new Set(input.trustedTests);

  // a criterion counts as mapped only if it is the issue's own text and every cited test exists
  const criteria: CriterionCheck[] = input.acceptanceCriteria.map((criterion) => {
    const tests = [...new Set(mapping.criteria.filter((m) => m.criterion.trim() === criterion.trim()).flatMap((m) => m.tests))];
    const real = tests.filter((t) => trusted.has(t));
    return { criterion, tests: real, mapped: real.length > 0 && real.length === tests.length };
  });

  const failed: string[] = [];
  const incomplete: string[] = [];
  if (r.exitCode !== 0) failed.push(`tests exited ${r.exitCode}`);

  const review = input.critic.review;
  const reviewForSha = review && review.sha === r.sha ? review : undefined;
  if (reviewForSha && reviewForSha.decision !== 'APPROVE') failed.push(`product critic ${reviewForSha.decision} for ${r.sha.slice(0, 7)}`);
  if (input.critic.required && !reviewForSha) {
    incomplete.push(review ? `critic review is for ${review.sha.slice(0, 7)}, not ${r.sha.slice(0, 7)}` : 'missing product critic review');
  }
  for (const c of criteria) if (!c.mapped) incomplete.push(`no trusted test mapped to: ${c.criterion}`);
  if (!parsed.success && input.mapping !== undefined) incomplete.push('criteria mapping was invalid');

  const overall: Overall = failed.length ? 'FAILED' : incomplete.length ? 'INCOMPLETE' : 'VERIFIED';
  return {
    sha: r.sha,
    overall,
    customer_validation: 'PENDING',
    exitCode: r.exitCode,
    criteria,
    reasons: [...failed, ...incomplete],
    summary_for_founder: mapping.summary_for_founder,
  };
}
