// how task data rides inside a board message: a json fence at the end of the text
import { block } from '@vercel/board';
import { SF_TASK_ID } from '../domain/sf-task-schema';
import { SfTaskMeta } from '../domain/schemas';

export function fence(meta: SfTaskMeta, registered = false) {
  const clean = SfTaskMeta.parse(meta);
  return registered ? block(SF_TASK_ID, clean) : '```json\n' + JSON.stringify(clean, null, 2) + '\n```';
}

export function readMeta(text: string): SfTaskMeta {
  const found = [...text.matchAll(/```json(?:#sf-task@1)?\n([\s\S]*?)\n```/g)].at(-1);
  if (!found) throw new Error('task has no sf-task data');
  return SfTaskMeta.parse(JSON.parse(found[1]));
}

// the human part of a task, without the data fence
export const body = (text: string) => text.replace(/```[\s\S]*?```/g, '').trim();
