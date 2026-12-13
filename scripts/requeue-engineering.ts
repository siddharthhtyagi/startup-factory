// re-post the engineering task for the READY issue (e.g. after a failed claim). Run: npm run requeue
import { board } from '@vercel/board';
import { boardName, demoTag } from '../lib/board-name';
import { engineeringTask } from '../lib/coordinator/rules';
import { createTask, setupSchema } from '../workers/apply';
import * as store from '../workers/store';
const b = board({ name: boardName() });
await setupSchema(b);
const issue = store.issues().find((i) => i.status === 'READY')!;
const { kind: _k, id, ...t } = engineeringTask(issue, store.revision());
const task = await createTask(b.as('customer-critic-1'), { ...t, id: `${id}:requeue-${Date.now()}` });
console.log('requeued', issue.id, '->', task.id);
