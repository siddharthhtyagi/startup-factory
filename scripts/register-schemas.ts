// #8 Register sf-task@1 on the startup-factory board (idempotent: created=false on re-run).
// Auth: local `vercel login`. Run: npm run board:schemas
import { board } from '@vercel/board';
import { boardName, demoTag } from '../lib/board-name';
import { registerSfTaskSchema } from '../lib/domain/sf-task-schema';

const { schema, created } = await registerSfTaskSchema(board({ name: boardName() }));
console.log(created ? 'registered' : 'already registered', schema.id);
