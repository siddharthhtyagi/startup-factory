// Re-run verification for an issue awaiting approval, e.g. after its hypothesis was revised (#39).
// The coordinator checks authorization freshness at verification time, so a superseded hypothesis
// turns into a stale block + founder decision. Run: npm run reverify -- I-1
import { board } from '@vercel/board';
import { boardName } from '../lib/board-name';
import { createTask, setupSchema } from '../workers/apply';
import * as store from '../workers/store';
const b = board({ name: boardName() });
await setupSchema(b);
const id = process.argv[2] ?? 'I-1';
const issue = store.issues().find((i) => i.id === id && i.candidateSha);
if (!issue) throw new Error(`no ${id} with a candidate sha`);
const sha = issue.candidateSha!;
const task = await createTask(
  b.as('engineer-1'),
  {
    id: `verify:${issue.id}:${sha}:re-${Date.now()}`,
    channel: 'verification',
    text: `Verify ${issue.id} at ${sha} with trusted tests from main (re-check after the hypothesis changed)`,
    labels: { capability: 'verification', step: 'verify' },
    forProfile: 'verifier-1',
    meta: { domain: 'verification', taskType: 'VERIFY', capability: 'verification', knowledgePaths: ['tests/acceptance/'], knowledgeRevision: sha, authorizationRef: issue.authorizedBy, attempt: issue.attempt },
  },
  process.env.SF_DEMO_REF?.trim() || undefined,
);
console.log('reverify', issue.id, '->', task.id);
