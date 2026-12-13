// server side board writes for the website
import { board } from '@vercel/board';
import { boardName } from '../board-name';
import type { CreateTask } from '../coordinator/actions';
import { fence } from './task-text';

export const sfBoard = () => board({ name: boardName() });

export async function postTasks(tasks: CreateTask[], as = 'orchestrator') {
  const sf = sfBoard().as(as);
  // needs can name another task in the same batch by its id; swap in the board's id once it exists
  const made = new Map<string, string>();
  for (const t of tasks) {
    const needs = t.needs?.map((n) => made.get(n) ?? n);
    const { task } = await sf.tasks.create(t.channel, {
      id: t.id,
      text: `${t.text}\n\n${fence(t.meta)}`,
      labels: t.labels,
      ...(needs?.length && { needs }),
    });
    made.set(t.id, task.id);
  }
  return [...made.values()];
}
