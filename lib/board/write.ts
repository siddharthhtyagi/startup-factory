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

/** #77 the founder's build chat with the engineer: one thread per idea in #product-development */
export async function findBuildThread(ref: string): Promise<{ id: string; replies: { id: string; text: string; createdAt: string }[] } | null> {
  const b = sfBoard();
  const { threads } = await b.threads({ channel: 'product-development', limit: 50 });
  const root = threads.map((t) => t.message).find((m) => m.labels?.kind === 'build' && m.text.includes(`REF: ${ref}`));
  if (!root) return null;
  const { replies } = await b.thread(root.id);
  return { id: root.id, replies: replies.map((r) => ({ id: r.id, text: r.text, createdAt: r.createdAt })) };
}

export async function openBuildThread(ref: string, idea: string) {
  const found = await findBuildThread(ref);
  if (found) return found.id;
  const written = await sfBoard()
    .as('founder')
    .post('product-development', { id: `build-${ref}`, text: `Build chat: the founder pressed Build. engineer-1 is assigned.\n\nREF: ${ref}\nIDEA: ${idea}`, labels: { kind: 'build' } });
  return written.id;
}
