// turns the coordinator's pure actions into board calls and records
import { block, type Board } from '@vercel/board';
import type { Action, CreateTask } from '../lib/coordinator/actions';
import { registerSfTaskSchema, SF_TASK_ID } from '../lib/domain/sf-task-schema';
import { SfTaskMeta } from '../lib/domain/schemas';
import { onMerged } from '../lib/coordinator/merge';
import { mergeIntoIntegration } from '../lib/engineering/merge-git';
import { guardTasks, limitsFromEnv, type OpenTask } from '../lib/coordinator/budget';
import { issues, ledger, saveIssue, saveLedger } from './store';

export type Handle = ReturnType<Board['as']>;

// the hosted board can refuse schema registration (403). the task data then goes in a plain json fence
let hasSchema = false;

export async function setupSchema(b: Board) {
  try {
    await registerSfTaskSchema(b);
    hasSchema = true;
  } catch (error) {
    if ((error as { status?: number }).status !== 403) throw error;
    console.warn('no permission to register sf-task@1, sending task data as plain json');
  }
}

const fence = (meta: SfTaskMeta) => (hasSchema ? block(SF_TASK_ID, meta) : '```json\n' + JSON.stringify(meta, null, 2) + '\n```');

// the data is always the last json fence in the text
export function readMeta(text: string): SfTaskMeta {
  const found = [...text.matchAll(/```json(?:#sf-task@1)?\n([\s\S]*?)\n```/g)].at(-1);
  if (!found) throw new Error('task has no sf-task data');
  return SfTaskMeta.parse(JSON.parse(found[1]));
}

// Board ids are idempotency keys. Scope them by idea, so H-1 of one idea never collides with
// H-1 of another (or with an earlier run on the same board) (#39)
export const scopedId = (id: string, ref?: string) => (ref && !id.startsWith(`${ref}:`) ? `${ref}:${id}` : id);

// ref ties every follow-up task to the founder's idea, so the board can group them
export async function createTask(sf: Handle, a: Omit<CreateTask, 'kind'>, ref?: string) {
  const meta = SfTaskMeta.parse(a.meta);
  const tag = ref && !/^REF: /m.test(a.text) ? `\n\nREF: ${ref}` : '';
  const { task } = await sf.tasks.create(a.channel, {
    id: scopedId(a.id, ref),
    text: `${a.text}${tag}\n\n${fence(meta)}`,
    labels: a.labels,
    ...(a.needs && { needs: a.needs }),
  });
  return task;
}

const DONE = new Set(['completed', 'cancelled', 'failed']);

// open tasks on the work channels, for duplicate checks (#68)
export async function openTasks(sf: Handle): Promise<OpenTask[]> {
  const out: OpenTask[] = [];
  for (const channel of ['customer-development', 'product-development', 'verification'] as const) {
    const { tasks } = await sf.tasks.list({ channel });
    for (const { message: m } of tasks) {
      if (DONE.has(m.task?.state ?? '')) continue;
      let hypothesis: string | undefined;
      try {
        const ref = readMeta(m.text).authorizationRef;
        if (ref) hypothesis = `${ref.hypothesisId}v${ref.version}`;
      } catch { /* task without sf-task data */ }
      const labels = (m.labels ?? {}) as Record<string, string>;
      out.push({ id: m.id, capability: labels.capability ?? '', text: m.text, ref: m.text.match(/^REF: (\S+)/m)?.[1], hypothesis });
    }
  }
  return out;
}

/**
 * Runs the coordinator's actions. Tasks first pass the budget guard (#68): per-idea task and
 * cost caps, a daily cost cap, depth on agent-proposed tasks, near-duplicate merging, loops.
 */
export async function apply(sf: Handle, proposed: Action[], ref?: string, ctx: { parentTaskId?: string } = {}) {
  let actions = proposed;
  let saved = ledger();
  if (proposed.some((a) => a.kind === 'createTask')) {
    const g = guardTasks({
      actions: proposed,
      ref,
      parentTaskId: ctx.parentTaskId,
      openTasks: await openTasks(sf),
      ledger: saved,
      today: new Date().toISOString().slice(0, 10),
      limits: limitsFromEnv(process.env),
    });
    saved = g.ledger;
    saveLedger(saved);
    for (const o of g.outcomes) if (o.outcome !== 'created') console.log(`guard ${o.outcome} ${o.id}${o.into ? ` into ${o.into}` : ''}${o.reason ? `: ${o.reason}` : ''}`);
    actions = g.actions;
  }
  // the guard knows tasks by their idempotency key; the Board gives them msg_ ids
  const boardId = new Map<string, string>();
  for (const a of actions) {
    if (a.kind === 'createTask') {
      const task = await createTask(sf, a, ref);
      boardId.set(a.id, task.id);
      if (a.id in saved.depth) {
        saved.depth[task.id] = saved.depth[a.id];
        saveLedger(saved);
      }
    } else if (a.kind === 'noteOnTask') await sf.reply(boardId.get(a.taskId) ?? a.taskId, a.text.slice(0, 3500));
    else if (a.kind === 'upsertIssue') saveIssue(a.issue);
    else if (a.kind === 'blockTask') await sf.tasks.block(a.taskId, a.reason);
    else if (a.kind === 'unblockTask') await sf.tasks.unblock(a.taskId);
    else if (a.kind === 'cancelTask') await sf.tasks.cancel(a.taskId, a.reason);
    else if (a.kind === 'decisionRequest')
      await sf.tasks.create('decisions', { id: scopedId(a.id, ref), text: ref ? `${a.text}\n\nREF: ${ref}` : a.text, labels: { step: 'decision', capability: 'founder' } });
    else if (a.kind === 'mergeCandidate') {
      // the gate already passed (lib/coordinator/merge.ts); this only performs the merge
      const issue = issues().find((i) => i.id === a.issueId && i.candidateSha === a.sha);
      if (!issue) throw new Error(`merge: no issue ${a.issueId} with candidate ${a.sha}`);
      const { mergeSha } = mergeIntoIntegration({ repoRoot: process.cwd(), sha: a.sha, into: a.into, message: `sf: merge ${issue.id} (${a.sha.slice(0, 7)}) into ${a.into}\n\n${a.gates.map((g) => `${g.gate}: ${g.reason}`).join('\n')}` });
      for (const next of onMerged({ issue, mergeSha, into: a.into })) if (next.kind === 'upsertIssue') saveIssue(next.issue);
      console.log(`merged ${issue.id} ${a.sha.slice(0, 7)} into ${a.into} as ${mergeSha.slice(0, 7)}`);
    } else console.log(`rejected ${a.subject}: ${a.reason}`);
  }
}
