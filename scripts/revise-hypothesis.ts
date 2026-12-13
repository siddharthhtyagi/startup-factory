// #13: ask the researcher for a new version of an existing hypothesis (e.g. after new evidence lands
// in workspace/customer-development/evidence/). Run: npm run revise -- H-1
import { board } from '@vercel/board';
import { boardName, demoTag } from '../lib/board-name';
import { createTask, setupSchema } from '../workers/apply';
import * as store from '../workers/store';

const id = process.argv[2];
const latest = store.hypotheses().filter((h) => h.id === id).sort((a, b) => b.version - a.version)[0];
if (!latest) throw new Error(`no hypothesis ${id}. have: ${[...new Set(store.hypotheses().map((h) => h.id))].join(', ')}`);

const b = board({ name: boardName() });
await setupSchema(b);
const revision = store.revision();
const task = await createTask(b.as('researcher-1'), {
  id: `research:${id}:v${latest.version + 1}:${Date.now()}`,
  channel: 'customer-development',
  text: `Revise ${id} v${latest.version} against the current customer evidence` + demoTag(),
  labels: { capability: 'customer-research', step: 'hypothesis' },
  meta: {
    domain: 'customer',
    taskType: 'GENERATE_HYPOTHESIS',
    capability: 'customer-research',
    knowledgePaths: ['workspace/customer-development/'],
    knowledgeRevision: revision,
    authorizationRef: { hypothesisId: id, version: latest.version },
    attempt: 0,
  },
});
console.log(`revision of ${id} v${latest.version} requested ->`, task.id);
