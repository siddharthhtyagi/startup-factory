// server side board writes for the website
import { board } from '@vercel/board';
import { boardName } from '../board-name';
import type { CreateTask } from '../coordinator/actions';
import { fence } from './task-text';

export const sfBoard = () => board({ name: boardName() });

export async function postTasks(tasks: CreateTask[], as = 'orchestrator') {
  const sf = sfBoard().as(as);
  const ids: string[] = [];
  for (const t of tasks) {
    const { task } = await sf.tasks.create(t.channel, {
      id: t.id,
      text: `${t.text}\n\n${fence(t.meta)}`,
      labels: t.labels,
      ...(t.needs && { needs: t.needs }),
    });
    ids.push(task.id);
  }
  return ids;
}
