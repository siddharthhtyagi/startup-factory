// #11: one real engineering step. A Factory Droid implements the filter feature in a worktree
// on sf/<taskId>, the coordinator commits it, checks scope, and pushes the branch.
// Run: npm run engineer -- [taskId]
import { resolve } from 'node:path';
import { runEngineering } from '../lib/engineering/engineer';

const taskId = process.argv[2] ?? `engineer-filter-${Date.now().toString(36)}`;

// Mirrors the acceptance criteria of the trusted test (tests/acceptance/filter.test.ts),
// which the agent cannot see from its cwd and must not edit.
const prompt = `You are working in a small TypeScript module (this directory). Implement this feature:

Add and export a function \`filterIncidents(incidents, { reviewed })\` in src/incidents.ts.
- It returns only the incidents whose \`reviewed\` flag equals the given boolean.
- It keeps the input order and must not mutate the input array or its items.
- Add tests for it in src/incidents.test.ts using node:test, in the style of the existing tests.
Run \`npm test\` and make sure everything passes. Only modify files in this directory.
Do not commit; just leave the changes in the working tree.`;

const result = await runEngineering({ repoRoot: resolve(import.meta.dirname, '..'), taskId, prompt });
console.log('\nRESULT', JSON.stringify(result, null, 2));
process.exitCode = result.ok ? 0 : 1;
