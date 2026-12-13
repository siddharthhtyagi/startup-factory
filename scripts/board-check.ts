// prints what the dashboard sees on the board. run: npx tsx --env-file=.env.local scripts/board-check.ts
import { board } from '@vercel/board';
import { boardName, demoTag } from '../lib/board-name';

const b = board({ name: boardName() });
for (const channel of ['customer-development', 'product-development', 'verification', 'decisions']) {
  try {
    const { threads } = await b.threads({ channel, limit: 50 });
    console.log(channel, threads.length, 'threads,', threads.filter((t) => t.message.task).length, 'tasks');
  } catch (e) {
    console.log(channel, 'ERROR', e instanceof Error ? e.message : e);
  }
}
