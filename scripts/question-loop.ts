// #41 product → customer question loop, live on the Board, then #76 the build:
// product scans an idea and asks customer development; its next task (product-plan) waits on the Board (needs)
// until every question is answered, then resumes with the answers. Prints each state change as proof.
// run: npm run question-loop -- "your idea"   (SF_BOARD_NAME picks the board)
import { board } from '@vercel/board';
import { boardName } from '../lib/board-name';
import { onIdea } from '../lib/coordinator/ideas';
import { createTask, setupSchema } from '../workers/apply';
import { askDroid } from '../workers/droid';
import { WORKERS } from '../workers/profiles';
import { runOne } from '../workers/runner';
import * as store from '../workers/store';

const idea = process.argv.slice(2).join(' ') || 'A shared incident inbox for small retail stores so shift leads stop missing real alarms';
const ref = `loop-${Date.now().toString(36)}`;
const b = board({ name: boardName() });
await setupSchema(b);
const by = (cap: string) => WORKERS.find((w) => w.capability === cap)!;
const log = (s: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);

const planState = async () => {
  const { tasks } = await b.as('orchestrator').tasks.list({ channel: 'product-development' });
  const plan = tasks.map((t) => t.message).find((m) => m.text.includes(`REF: ${ref}`) && /^Plan the first version/.test(m.text));
  return plan ? `${plan.task?.state} (${plan.id})` : 'not created';
};

const scan = onIdea({ ideaId: ref, text: idea, revision: store.revision() }).find((t) => t.labels.capability === 'product-scan')!;
await createTask(b.as('orchestrator'), scan, ref);
log(`idea ${ref}: product-scan posted`);

await runOne(b, by('product-scan'), askDroid);
log(`product asked its questions. product-plan task: ${await planState()}`);

const early = await runOne(b, by('product-plan'), askDroid);
log(`engineer-1 tries to claim product-plan before the answers: ${early ? 'CLAIMED (wrong)' : 'nothing claimable, it is waiting'}`);

let answered = 0;
while (await runOne(b, by('customer-question'), askDroid)) log(`customer development answered question ${++answered}. product-plan task: ${await planState()}`);

const resumed = await runOne(b, by('product-plan'), askDroid);
log(`after ${answered} answers, engineer-1 ${resumed ? 'claimed and completed product-plan' : 'found nothing to claim'}. product-plan task: ${await planState()}`);
// #76 the plan is not the end: engineer-1 builds it with Factory in builds/<ref>/ on its own branch
const built = await runOne(b, by('idea-build'), askDroid);
const { tasks: product } = await b.as('orchestrator').tasks.list({ channel: 'product-development' });
const build = product.map((t) => t.message).find((m) => m.text.includes(`REF: ${ref}`) && /^Build the first version/.test(m.text));
log(`engineer-1 ${built ? 'claimed the build' : 'found no build to claim'}. build task: ${build ? `${build.task?.state} (${build.id})` : 'not created'}`);
log(`dashboard: /?idea=${ref}`);
process.exit(0);
