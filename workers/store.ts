// git-native state: one json file per record under workspace/, so every change shows up in git
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EngineeringIssue, Evidence, Hypothesis, ProductReview } from '../lib/domain/schemas';
import { emptyLedger, type Ledger } from '../lib/coordinator/budget';

const root = () => process.env.SF_STATE_DIR ?? 'workspace';
const HYPOTHESES = 'customer-development/hypotheses';
const ISSUES = 'product-development/issues';
const EVIDENCE = 'customer-development/evidence';

const files = (dir: string, ext: string) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort().map((f) => join(dir, f)) : [];

function save(dir: string, name: string, data: unknown) {
  mkdirSync(join(root(), dir), { recursive: true });
  writeFileSync(join(root(), dir, name), JSON.stringify(data, null, 2) + '\n');
}

const load = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

export const hypotheses = () => files(join(root(), HYPOTHESES), '.json').map((f) => Hypothesis.parse(load(f)));
export const saveHypothesis = (h: Hypothesis) => save(HYPOTHESES, `${h.id}.v${h.version}.json`, Hypothesis.parse(h));

export const issues = () => files(join(root(), ISSUES), '.json').map((f) => EngineeringIssue.parse(load(f)));
export const saveIssue = (i: EngineeringIssue) => save(ISSUES, `${i.id}.json`, EngineeringIssue.parse(i));

// #68 budget ledger: tasks and cost per idea and day, task depths, refused proposals
const LEDGER = 'coordinator/ledger.json';
export function ledger(): Ledger {
  const path = join(root(), LEDGER);
  return existsSync(path) ? { ...emptyLedger(), ...load(path) } : emptyLedger();
}
export const saveLedger = (l: Ledger) => save('coordinator', 'ledger.json', l);

// #52 product critic reviews, one per candidate sha
const REVIEWS = 'product-development/reviews';
export const saveReview = (r: ProductReview) => save(REVIEWS, `${r.sha}.json`, ProductReview.parse(r));
export function reviewFor(sha: string): ProductReview | undefined {
  const path = join(root(), REVIEWS, `${sha}.json`);
  return existsSync(path) ? ProductReview.parse(load(path)) : undefined;
}

// front matter is simple "key: value" lines
export function parseEvidence(raw: string): Evidence {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error('evidence file has no front matter');
  const meta = Object.fromEntries(
    m[1].split('\n').filter((l) => l.includes(':')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]),
  );
  return Evidence.parse({ ...meta, synthetic: meta.synthetic === 'true', text: m[2].trim() });
}

// real evidence (#7) wins over the built-in samples
export function evidence(): Evidence[] {
  const real = files(join(root(), EVIDENCE), '.md');
  const paths = real.length ? real : files('workers/fixtures', '.md');
  return paths.map((f) => parseEvidence(readFileSync(f, 'utf8')));
}

export function saveEvidence(e: Evidence) {
  const clean = Evidence.parse(e);
  const front = ['id', 'source', 'segment', 'collected', 'synthetic'].map((k) => `${k}: ${String(clean[k as keyof Evidence]).replace(/\n/g, ' ')}`).join('\n');
  mkdirSync(join(root(), EVIDENCE), { recursive: true });
  writeFileSync(join(root(), EVIDENCE, `${clean.id}.md`), `---\n${front}\n---\n${clean.text}\n`);
}

export const evidenceById = (ids: string[]) => {
  const all = evidence();
  const picked = all.filter((e) => ids.includes(e.id));
  return picked.length ? picked : all;
};

// the feature a hypothesis suggests, written by the researcher, read when the critic supports it
const PROPOSALS = 'product-development/proposals';
type Proposal = { title: string; acceptanceCriteria: string[] };

export const saveProposal = (hypothesisId: string, p: Proposal) => save(PROPOSALS, `${hypothesisId}.json`, p);

export function proposalFor(hypothesisId: string): { id: string; title: string; acceptanceCriteria: string[]; depth: number } | undefined {
  const path = join(root(), PROPOSALS, `${hypothesisId}.json`);
  if (!existsSync(path)) return undefined;
  const p = load(path) as Proposal;
  return { id: `I-${issues().length + 1}`, title: p.title, acceptanceCriteria: p.acceptanceCriteria, depth: 1 };
}

export function revision() {
  return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
}
