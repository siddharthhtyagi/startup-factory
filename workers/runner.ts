// #9 worker runner. claims board tasks by capability, runs the matching profile, hands results to the coordinator
// usage: npm run worker -- [profile ...] [--seed] [--watch]
import { pathToFileURL } from 'node:url';
import { board, type Board } from '@vercel/board';
import { findBlocks } from '@vercel/board/schemas';
import { SfTaskMeta } from '../lib/domain/schemas';
import { registerSfTaskSchema } from '../lib/domain/sf-task-schema';
import { apply, createTask, type Handle } from './apply';
import { askDroid, type Ask } from './droid';
import { WORKERS, type Worker } from './profiles';
import * as store from './store';

const LEASE_S = 300;

export async function seed(sf: Handle) {
  const revision = store.revision();
  const task = await createTask(sf, {
    id: `research:${revision.slice(0, 7)}:${Date.now()}`,
    channel: 'customer-development',
    text: 'Generate a hypothesis from the customer evidence',
    labels: { capability: 'customer-research', step: 'hypothesis' },
    meta: {
      domain: 'customer',
      taskType: 'GENERATE_HYPOTHESIS',
      capability: 'customer-research',
      knowledgePaths: ['workspace/customer-development/'],
      knowledgeRevision: revision,
      attempt: 0,
    },
  });
  console.log('seeded', task.id);
}

// open engineering and verify tasks, grouped by the issue id in their text
async function openTaskIds(sf: Handle) {
  const out: Record<string, string[]> = {};
  for (const channel of ['product-development', 'verification']) {
    const { tasks } = await sf.tasks.list({ channel });
    for (const { message: t } of tasks) {
      const issue = t.text.match(/\bI-\d+\b/)?.[0];
      if (issue && !['completed', 'cancelled', 'failed'].includes(t.task?.state ?? '')) (out[issue] ??= []).push(t.id);
    }
  }
  return out;
}

export async function runOne(b: Board, worker: Worker, ask: Ask): Promise<boolean> {
  const sf = b.as(worker.name);
  const claim = await sf.tasks.claim({ channel: worker.channel, label: { capability: worker.capability }, lease: LEASE_S, wait: 5 });
  if (!claim) return false;

  console.log(`${worker.name} claimed ${claim.task.id}`);
  const beat = setInterval(() => claim.renew(LEASE_S).catch(() => {}), 60_000);
  try {
    const found = findBlocks(claim.task.text).find((f) => f.data);
    const meta = SfTaskMeta.parse(found?.data);
    const { summary, actions } = await worker.run({ taskId: claim.task.id, meta, ask, openTaskIds: () => openTaskIds(sf) });
    await apply(sf, actions);
    await claim.complete(summary.slice(0, 2000));
    console.log(`${worker.name} completed: ${summary}`);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`${worker.name} failed: ${reason}`);
    await claim.fail(reason.slice(0, 500));
  } finally {
    clearInterval(beat);
  }
  return true;
}

// keep going until a full pass finds nothing to do
export async function drain(b: Board, workers: Worker[], ask: Ask) {
  let worked = true;
  while (worked) {
    worked = false;
    for (const worker of workers) worked = (await runOne(b, worker, ask)) || worked;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const names = args.filter((a) => !a.startsWith('--'));
  const workers = names.length ? WORKERS.filter((w) => names.includes(w.name)) : WORKERS;
  if (!workers.length) throw new Error(`unknown profile. pick from: ${WORKERS.map((w) => w.name).join(', ')}`);

  const b = board({ name: process.env.BOARD_NAME || 'startup-factory' });
  await registerSfTaskSchema(b);
  if (args.includes('--seed')) await seed(b.as('researcher-1'));
  do await drain(b, workers, askDroid);
  while (args.includes('--watch'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
