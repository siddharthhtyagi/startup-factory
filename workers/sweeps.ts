// #65 Scheduled sweeps on the Board. The coordinator profile ("orchestrator") owns one Board
// schedule per sweep; each send posts a `sweep: <kind>` message. Any running worker answers it:
// it runs the deterministic sweep (lib/coordinator/sweeps.ts), applies the actions through the
// normal executor, replies with the summary, and labels the message `sweep-state: done`.
//
// usage: npm run sweeps -- --schedule     create the schedules that are missing
//        npm run sweeps -- --list         list the pending schedules
//        npm run sweeps -- --cancel       cancel every sweep schedule
//        npm run sweeps -- --run <kind>   post one sweep now and answer it (stale-work, strategy-review, evidence, lease)
import { pathToFileURL } from 'node:url';
import { board, type Board } from '@vercel/board';
import { boardName } from '../lib/board-name';
import {
  evidenceSweep, isSweepKind, leaseSweep, staleWorkSweep, strategyReview, SWEEP_KINDS, SWEEP_LABEL, SWEEPS,
  type SweepKind, type SweepResult,
} from '../lib/coordinator/sweeps';
import { apply, setupSchema, type Handle } from './apply';
import * as store from './store';

export const COORDINATOR = 'orchestrator';
const DONE = new Set(['completed', 'cancelled', 'failed']);

const sweepPost = (kind: SweepKind) => ({ text: `SWEEP: ${kind}\n${SWEEPS[kind].title}`, labels: { [SWEEP_LABEL]: kind } });

/** Creates the Board schedules that don't exist yet. Needs a board with a scheduler. */
export async function ensureSchedules(b: Board, kinds: readonly SweepKind[] = SWEEP_KINDS) {
  const sf = b.as(COORDINATOR);
  const have = new Set((await sf.schedules()).map((s) => s.labels[SWEEP_LABEL]).filter(Boolean));
  const made: string[] = [];
  for (const kind of kinds) {
    if (have.has(kind)) continue;
    const s = await sf.schedule(SWEEPS[kind].channel, { ...sweepPost(kind), every: SWEEPS[kind].every });
    made.push(`${kind} every ${SWEEPS[kind].every} (${s.id})`);
  }
  return made;
}

export async function cancelSchedules(b: Board) {
  const sf = b.as(COORDINATOR);
  const out: string[] = [];
  for (const s of await sf.schedules()) {
    const kind = s.labels[SWEEP_LABEL];
    if (!kind) continue;
    const { canceled } = await sf.cancelSchedule(s.id);
    out.push(`${kind} ${s.id}: ${canceled ? 'canceled' : 'already done'}`);
  }
  return out;
}

// open engineering and verify tasks, grouped by the issue id in their text
async function openTaskIds(sf: Handle) {
  const out: Record<string, string[]> = {};
  for (const channel of ['product-development', 'verification']) {
    const { tasks } = await sf.tasks.list({ channel });
    for (const { message: t } of tasks) {
      const issue = t.text.match(/\bI-\d+\b/)?.[0];
      if (issue && !DONE.has(t.task?.state ?? '')) (out[issue] ??= []).push(t.id);
    }
  }
  return out;
}

async function leaseTasks(sf: Handle) {
  const out = [];
  for (const channel of ['customer-development', 'product-development', 'verification']) {
    const { tasks } = await sf.tasks.list({ channel });
    for (const { message: m } of tasks)
      if (m.task) out.push({ id: m.id, text: m.text, epoch: m.task.epoch ?? 0, state: m.task.state ?? '', claim: m.task.claim ?? null });
  }
  return out;
}

/** Runs one sweep against the local knowledge base and the Board. */
export async function runSweep(sf: Handle, kind: SweepKind): Promise<SweepResult> {
  if (kind === 'stale-work') return staleWorkSweep({ hypotheses: store.hypotheses(), issues: store.issues(), openTaskIds: await openTaskIds(sf) });
  if (kind === 'strategy-review') return strategyReview({ hypotheses: store.hypotheses(), evidence: store.evidence() });
  if (kind === 'evidence') return evidenceSweep({ hypotheses: store.hypotheses(), evidence: store.evidence(), revision: store.revision() });
  return leaseSweep(await leaseTasks(sf), new Date());
}

/** Answers every sweep message not yet done. Returns how many it answered. */
export async function answerSweeps(b: Board): Promise<number> {
  const sf = b.as(COORDINATOR);
  let n = 0;
  for (const kind of SWEEP_KINDS) {
    const { threads } = await sf.threads({ channel: SWEEPS[kind].channel, label: { [SWEEP_LABEL]: kind } }).catch(() => ({ threads: [] }));
    for (const { message: m } of threads) {
      const labels = (m.labels ?? {}) as Record<string, string>;
      if (labels[SWEEP_LABEL] !== kind || labels['sweep-state']) continue;
      // claim it first so two workers don't both answer
      await sf.label(m.id, { set: { 'sweep-state': 'running' } });
      const result = await runSweep(sf, kind);
      if (result.actions.length) await apply(sf, result.actions, undefined, { parentTaskId: m.id });
      await sf.reply(m.id, { text: result.summary, labels: { 'sweep-result': kind } });
      await sf.label(m.id, { set: { 'sweep-state': 'done' } });
      console.log(result.summary);
      n++;
    }
  }
  return n;
}

async function main() {
  const args = process.argv.slice(2);
  const b = board({ name: boardName() });
  await setupSchema(b);
  if (args.includes('--cancel')) return console.log((await cancelSchedules(b)).join('\n') || 'no sweep schedules');
  if (args.includes('--list'))
    return console.log((await b.as(COORDINATOR).schedules()).filter((s) => s.labels[SWEEP_LABEL]).map((s) => `${s.labels[SWEEP_LABEL]} ${s.id} first ${s.first}`).join('\n') || 'no sweep schedules');
  if (args.includes('--schedule')) return console.log((await ensureSchedules(b)).join('\n') || 'all sweep schedules already exist');
  const i = args.indexOf('--run');
  const kind = i >= 0 ? args[i + 1] : undefined;
  if (!isSweepKind(kind)) throw new Error(`pick one: --schedule, --list, --cancel, or --run <${SWEEP_KINDS.join('|')}>`);
  await b.as(COORDINATOR).post(SWEEPS[kind].channel, sweepPost(kind));
  await answerSweeps(b);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
