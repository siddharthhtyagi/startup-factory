// #4 Factory smoke test: one Droid session on demo-product/, print assistant text.
// Auth: FACTORY_API_KEY in .env.local. Run: npm run smoke:factory
import { resolve } from 'node:path';
import { DroidMessageType, createSession } from '@factory/droid-sdk/node';

if (!process.env.FACTORY_API_KEY?.trim()) {
  console.error('FAIL: FACTORY_API_KEY is not set (put it in .env.local)');
  process.exit(1);
}

const cwd = resolve(import.meta.dirname, '..', 'demo-product');
console.log('droid session cwd:', cwd);
const session = await createSession({ cwd });

try {
  let text = '';
  for await (const msg of session.stream('Summarize this repository in 3 bullet points. Do not modify any files.')) {
    if (msg.type === DroidMessageType.Assistant) {
      process.stdout.write(msg.text);
      text += msg.text;
    }
    if (msg.type === DroidMessageType.Result && !msg.success) {
      throw new Error(msg.error?.message ?? `turn ended: ${msg.subtype}`);
    }
  }
  if (!text) throw new Error('turn produced no assistant text');
  console.log('\n\nOK: real Droid response received');
} finally {
  await session.close();
}
