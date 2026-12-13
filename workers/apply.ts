// turns the coordinator's pure actions into board calls and records
import { block, type Board } from '@vercel/board';
import type { Action, CreateTask } from '../lib/coordinator/actions';
import { SF_TASK_ID } from '../lib/domain/sf-task-schema';
import { SfTaskMeta } from '../lib/domain/schemas';
import { saveIssue } from './store';

export type Handle = ReturnType<Board['as']>;

export async function createTask(sf: Handle, a: Omit<CreateTask, 'kind'>) {
  const meta = SfTaskMeta.parse(a.meta);
  const { task } = await sf.tasks.create(a.channel, {
    id: a.id,
    text: `${a.text}\n\n${block(SF_TASK_ID, meta)}`,
    labels: a.labels,
    ...(a.needs && { needs: a.needs }),
  });
  return task;
}

export async function apply(sf: Handle, actions: Action[]) {
  for (const a of actions) {
    if (a.kind === 'createTask') await createTask(sf, a);
    else if (a.kind === 'upsertIssue') saveIssue(a.issue);
    else if (a.kind === 'blockTask') await sf.tasks.block(a.taskId, a.reason);
    else if (a.kind === 'unblockTask') await sf.tasks.unblock(a.taskId);
    else if (a.kind === 'cancelTask') await sf.tasks.cancel(a.taskId, a.reason);
    else if (a.kind === 'decisionRequest')
      await sf.tasks.create('decisions', { id: a.id, text: a.text, labels: { step: 'decision', capability: 'founder' } });
    else console.log(`rejected ${a.subject}: ${a.reason}`);
  }
}
