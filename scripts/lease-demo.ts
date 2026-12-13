// #43 lease recovery: worker A claims a task with a short lease and is killed (SIGKILL) mid-task.
// after the lease runs out, worker B (a different profile) claims the same task and completes it.
// A's stale claim can no longer complete it: the Board answers 409 claim_lost.
// run: npm run lease-demo   (uses SF_BOARD_NAME; tags the task with SF_DEMO_REF so the dashboard shows it)
import { spawn } from 'node:child_process';
import { sfBoard } from '../lib/board/write';

const LEASE_S = 30; // the Board allows 30..3600
const CHANNEL = 'verification';
const ref = process.env.SF_DEMO_REF;
const log = (s: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);

// child mode: worker A claims, says what it holds, then hangs as if mid-task until it is killed
if (process.argv[2] === '--worker-a') {
  const a = sfBoard().as('lease-worker-a');
  const claim = await a.tasks.claim(process.argv[3], { lease: LEASE_S });
  await a.reply(process.argv[3], `lease-worker-a claimed this task (lease ${LEASE_S}s) and started working.`);
  console.log(JSON.stringify({ epoch: claim.epoch, token: claim.token }));
  await new Promise(() => {}); // working... until SIGKILL
}

const b = sfBoard();
const created = await b.as('researcher-1').tasks.create(CHANNEL, {
  id: `lease-demo:${Date.now()}`,
  text: `Lease recovery demo: a worker is killed mid-task and another one picks the task up.${ref ? `\n\nREF: ${ref}` : ''}`,
  labels: { capability: 'lease-demo', step: 'lease-demo' },
});
const id = created.task.id;
log(`created task ${id}`);

const child = spawn(process.execPath, [...process.execArgv, process.argv[1], '--worker-a', id], { stdio: ['ignore', 'pipe', 'inherit'], env: process.env });
const proof = await new Promise<{ epoch: number; token: string }>((res, rej) => {
  child.stdout.on('data', (d) => res(JSON.parse(String(d).trim().split('\n').pop()!)));
  child.on('exit', (c) => rej(new Error(`worker A exited early (${c})`)));
});
log(`worker A (pid ${child.pid}) holds the claim, epoch ${proof.epoch}`);
child.removeAllListeners('exit');
child.kill('SIGKILL');
log('worker A killed with SIGKILL before completing');

const B = b.as('lease-worker-b');
try {
  await B.tasks.claim(id, { lease: LEASE_S });
  log('UNEXPECTED: B claimed while A still held the lease');
} catch (e) {
  log(`B tries now: refused while A's lease is live (${(e as { status?: number }).status ?? ''} ${(e as Error).message.slice(0, 80)})`);
}
log(`waiting ${LEASE_S + 3}s for A's lease to expire...`);
await new Promise((r) => setTimeout(r, (LEASE_S + 3) * 1000));

const claimB = await B.tasks.claim(id, { lease: 60 });
log(`worker B claimed the task after the lease expired (epoch ${claimB.epoch})`);
await B.reply(id, `lease-worker-b picked this up: lease-worker-a's lease expired without a result.`);
await claimB.complete('Recovered by lease-worker-b after lease-worker-a was killed.');
log('worker B completed the task');

try {
  await b.as('lease-worker-a').tasks.held(id, proof).complete('stale result from A');
  log('UNEXPECTED: stale A completed');
} catch (e) {
  log(`stale worker A tries to complete: ${(e as { status?: number }).status ?? ''} ${(e as Error).message.slice(0, 100)}`);
}
process.exit(0);
