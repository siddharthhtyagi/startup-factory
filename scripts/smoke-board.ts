// #3 Board smoke test: create a task, claim it as researcher-1, complete it.
// Auth: local `vercel login` session (no env var needed). Run: npm run smoke:board
import { board } from '@vercel/board';
import { boardName, demoTag } from '../lib/board-name';

const sf = board({ name: boardName() }).as('researcher-1');
const stamp = new Date().toISOString();

const { task } = await sf.tasks.create('customer-development', {
  text: `smoke test ${stamp}`,
  labels: { step: 'hypothesis' },
});
console.log('created task', task.id);

const claim = await sf.tasks.claim({
  channel: 'customer-development',
  label: { step: 'hypothesis' },
  wait: 10,
});
if (!claim) {
  console.error('FAIL: no task claimable within 10s');
  process.exit(1);
}
console.log('claimed', claim.task.id, claim.task.id === task.id ? '(same task)' : '(a different open task)');

const done = await claim.complete(`hello from researcher-1 at ${stamp}`);
console.log('completed', JSON.stringify(done, null, 2));
