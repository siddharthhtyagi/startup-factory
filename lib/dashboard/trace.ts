// turns raw board threads into the founder's trace: evidence -> hypothesis -> critique -> feature -> verification
// pure functions only, so the page and the tests share them

export type BoardTask = {
  id: string;
  channel: string;
  text: string;
  labels: Record<string, string>;
  state: string; // ready | claimed | blocked | completed | failed | cancelled | waiting
  result: string | null;
  reason: string | null;
  blocked: string | null;
  by: string | null; // profile that last held it
  createdAt: string;
};

export type Meta = { taskType?: string; authorizationRef?: { hypothesisId: string; version: number } };

export type Stage = { label: string; state: 'done' | 'active' | 'waiting' | 'held' | 'failed' | 'none'; detail?: string; by?: string | null };

export type HypothesisTrace = {
  id: string;
  version: number;
  claim: string;
  verdict: string | null;
  rationale: string | null;
  status: 'SUPPORTED' | 'HELD' | 'BLOCKED_STALE' | 'VERIFIED' | 'IN_PROGRESS' | 'REJECTED' | 'PROPOSED';
  stages: Stage[];
  issueId: string | null;
  createdAt: string;
};

export type Decision = { id: string; text: string; state: string; createdAt: string };

export function readMeta(text: string): Meta {
  const found = [...text.matchAll(/```json(?:#sf-task@1)?\n([\s\S]*?)\n```/g)].at(-1);
  if (!found) return {};
  try {
    return JSON.parse(found[1]) as Meta;
  } catch {
    return {};
  }
}

export const title = (text: string) => text.replace(/```[\s\S]*?```/g, '').trim().split('\n')[0] ?? '';

const HYP = /^(H-\d+) v(\d+): ([\s\S]*)$/;
const VERDICT = /^(SUPPORTED|NEEDS_MORE_EVIDENCE|CONTRADICTED|REVISE): ([\s\S]*)$/;

const live = (t: BoardTask): Stage['state'] =>
  t.state === 'completed' ? 'done' : t.state === 'blocked' ? 'held' : t.state === 'failed' || t.state === 'cancelled' ? 'failed' : t.state === 'claimed' ? 'active' : 'waiting';

export function buildTraces(tasks: BoardTask[]): HypothesisTrace[] {
  const research = tasks.filter((t) => t.labels.step === 'hypothesis');
  const critiques = tasks.filter((t) => t.labels.step === 'critique');
  const engineering = tasks.filter((t) => t.channel === 'product-development');
  const verifying = tasks.filter((t) => t.channel === 'verification');

  const traces: HypothesisTrace[] = [];
  for (const r of research) {
    const m = r.result?.match(HYP);
    if (!m) {
      // still running, or failed before it wrote anything
      traces.push({
        id: '…', version: 0, claim: r.state === 'failed' ? `research failed: ${r.reason ?? 'unknown'}` : 'researcher is reading the evidence',
        verdict: null, rationale: null, status: 'PROPOSED', issueId: null, createdAt: r.createdAt,
        stages: [{ label: 'Evidence', state: 'done' }, { label: 'Hypothesis', state: live(r), by: r.by }],
      });
      continue;
    }
    const [, id, v, claim] = m;
    const version = Number(v);
    const critique = critiques.find((c) => readMeta(c.text).authorizationRef?.hypothesisId === id && readMeta(c.text).authorizationRef?.version === version);
    const vm = critique?.result?.match(VERDICT);
    const verdict = vm?.[1] ?? null;

    const eng = engineering.filter((e) => readMeta(e.text).authorizationRef?.hypothesisId === id && readMeta(e.text).authorizationRef?.version === version);
    const issueId = eng.map((e) => title(e.text).match(/\bI-\d+\b/)?.[0]).find(Boolean) ?? null;
    const latestEng = eng.at(-1);
    const ver = issueId ? verifying.filter((t) => t.text.includes(issueId)).at(-1) : undefined;

    const stages: Stage[] = [
      { label: 'Evidence', state: 'done' },
      { label: 'Hypothesis', state: 'done', by: r.by, detail: `${id} v${version}` },
      critique
        ? { label: 'Critique', state: live(critique), by: critique.by, detail: verdict ?? undefined }
        : { label: 'Critique', state: 'waiting' },
      latestEng
        ? { label: 'Feature', state: live(latestEng), by: latestEng.by, detail: issueId ?? undefined }
        : { label: 'Feature', state: verdict && verdict !== 'SUPPORTED' ? 'none' : 'waiting' },
      ver ? { label: 'Verification', state: live(ver), by: ver.by, detail: ver.result ?? undefined } : { label: 'Verification', state: latestEng ? 'waiting' : 'none' },
    ];

    const stale = [latestEng, ver].some((t) => t?.state === 'blocked' && /stale/i.test(t.blocked ?? ''));
    const status: HypothesisTrace['status'] = stale
      ? 'BLOCKED_STALE'
      : [latestEng, ver].some((t) => t?.state === 'cancelled')
        ? 'REJECTED'
        : ver?.state === 'completed'
          ? 'VERIFIED'
          : latestEng
            ? 'IN_PROGRESS'
            : verdict === 'SUPPORTED'
              ? 'SUPPORTED'
              : verdict
                ? 'HELD'
                : 'PROPOSED';

    traces.push({ id, version, claim: claim.trim(), verdict, rationale: vm?.[2]?.trim() ?? critique?.reason ?? null, status, stages, issueId, createdAt: r.createdAt });
  }
  return traces.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function openDecisions(tasks: BoardTask[]): Decision[] {
  return tasks
    .filter((t) => t.channel === 'decisions' && !['completed', 'cancelled'].includes(t.state))
    .map((t) => ({ id: t.id, text: title(t.text), state: t.state, createdAt: t.createdAt }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
