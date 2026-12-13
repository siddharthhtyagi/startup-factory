// prints what the dashboard shows at /?idea=<ref> for the configured board (#39)
// usage: npm run demo-check -- <ref>   (defaults to SF_DEMO_REF)
import { boardName } from '../lib/board-name';
import { readBoard } from '../lib/dashboard/board-read';
import { boardView } from '../lib/dashboard/notes';

const ref = process.argv[2] ?? process.env.SF_DEMO_REF ?? null;
const view = boardView(await readBoard(), ref);
console.log(`board ${boardName()} · /?idea=${ref} · ${view.notes.length} notes\nidea: ${view.idea}`);
for (const n of view.notes) console.log(`[${n.column}] ${n.team.padEnd(12)} ${n.agent ?? ''}  ${n.title.slice(0, 110)}${n.result ? `\n      → ${n.result.slice(0, 140)}` : ''}`);
