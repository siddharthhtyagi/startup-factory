// #42 turns strategist-1's founder decision text back into parts the dashboard can lay out
export type StrategyView = {
  hypothesisId: string;
  recommendation: string;
  label: string;
  rationale: string;
  forIds: string[];
  againstIds: string[];
  alternatives: string[];
  affects: string[];
  next: string | null;
};

export const RECOMMENDATION_LABEL: Record<string, string> = {
  PERSEVERE: 'Persevere',
  INVESTIGATE: 'Investigate first',
  ADJUST_ROADMAP: 'Adjust the roadmap',
  PROPOSE_PIVOT: 'Propose a pivot',
};

const ids = (s?: string) => (s ?? '').match(/\bE-[\w-]+\b/g) ?? [];

export function parseStrategy(text: string): StrategyView | null {
  const head = text.match(/^Strategy for (\S+?)(?: \(strategist-1\))?: ([A-Z_]+)\.?/m);
  if (!head) return null;
  const after = text.slice((head.index ?? 0) + head[0].length);
  const sides = after.match(/\nFor: ([^\n]*?)\. Against: ([^\n]*?)\.(?:\n|$)/);
  return {
    hypothesisId: head[1],
    recommendation: head[2],
    label: RECOMMENDATION_LABEL[head[2]] ?? head[2],
    rationale: (sides ? after.slice(0, sides.index) : after).trim(),
    forIds: ids(sides?.[1]),
    againstIds: ids(sides?.[2]),
    alternatives: after.match(/^Alternatives: (.*)\.$/m)?.[1].split(' | ').filter(Boolean) ?? [],
    affects: after.match(/^Affects: (.*)\.$/m)?.[1].split(', ').filter(Boolean) ?? [],
    next: after.match(/^Next experiment: (.*)$/m)?.[1] ?? null,
  };
}
