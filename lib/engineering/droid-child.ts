/**
 * Child process entry point: one Factory Droid session in process.cwd(), prompt on stdin.
 * Spawned by runFactory() with an environment holding only FACTORY_API_KEY, PATH and HOME.
 * Exits 0 when the session reports success, 1 otherwise.
 */
import { DroidMessageType, createSession } from '@factory/droid-sdk/node';

const chunks: Buffer[] = [];
for await (const c of process.stdin) chunks.push(c as Buffer);
const prompt = Buffer.concat(chunks).toString('utf8').trim();
if (!prompt) {
  console.error('droid-child: empty prompt');
  process.exit(2);
}

const session = await createSession({ cwd: process.cwd() });
let ok = false;
try {
  for await (const msg of session.stream(prompt)) {
    if (msg.type === DroidMessageType.Assistant) process.stdout.write(msg.text + '\n');
    if (msg.type === DroidMessageType.Result) {
      ok = msg.success;
      if (!msg.success) console.error(`droid failed (${msg.subtype}): ${msg.error?.message ?? 'unknown error'}`);
    }
  }
} finally {
  await session.close();
}
process.exit(ok ? 0 : 1);
