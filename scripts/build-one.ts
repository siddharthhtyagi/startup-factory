// #76 proof: post one idea-build note and run only the builder on it, printing every step.
// run: npx tsx --env-file=.env.local scripts/build-one.ts "idea" "plan"   (SF_BOARD_NAME picks the board)
import { board } from '@vercel/board';
import { boardName } from '../lib/board-name';
import { onPlan } from '../lib/coordinator/ideas';
import { createTask, setupSchema } from '../workers/apply';
import { askDroid } from '../workers/droid';
import { ideaBuilder } from '../workers/build';
import { runOne } from '../workers/runner';
import * as store from '../workers/store';

const idea = process.argv[2] || 'A tip pool calculator for small restaurants so shift managers stop doing payouts by hand on paper';
const plan =
  process.argv[3] ||
  'One page: enter each worker, their role and hours for the shift, plus total tips. Split tips by hours with a role weight (servers 1.0, bussers 0.5, bar 0.75), round to cents so the payouts add up exactly to the total, and show a printable payout table. Core split logic in a plain Node module with tests.';
const ref = `build-${Date.now().toString(36)}`;
const b = board({ name: boardName() });
await setupSchema(b);
const log = (s: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);

const [t] = onPlan({ ideaId: ref, idea, plan, revision: store.revision(), planTaskId: `manual-${ref}` });
await createTask(b.as('orchestrator'), t, ref);
log(`idea ${ref}: idea-build posted. watch it at /?idea=${ref}`);
const worked = await runOne(b, ideaBuilder, askDroid);
log(worked ? 'builder finished its turn on the note' : 'builder found nothing to claim');
const { tasks } = await b.as('orchestrator').tasks.list({ channel: 'product-development' });
const m = tasks.map((x) => x.message).find((x) => x.text.includes(`REF: ${ref}`));
log(`note state: ${m?.task?.state}`);
