// one fresh factory session per task, run in an empty temp folder so it only sees the prompt
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DroidMessageType, createSession } from '@factory/droid-sdk/node';

export type Ask = (prompt: string) => Promise<string>;

export const askDroid: Ask = async (prompt) => {
  if (!process.env.FACTORY_API_KEY?.trim()) throw new Error('FACTORY_API_KEY is not set');
  const cwd = mkdtempSync(join(tmpdir(), 'sf-'));
  const modelId = process.env.DROID_MODEL?.trim();
  const session = await createSession({ cwd, ...(modelId && { modelId }) });
  try {
    let text = '';
    for await (const msg of session.stream(prompt)) {
      if (msg.type === DroidMessageType.Assistant) text += msg.text;
      if (msg.type === DroidMessageType.Result && !msg.success) throw new Error(msg.error?.message ?? msg.subtype);
    }
    return text;
  } finally {
    await session.close();
    rmSync(cwd, { recursive: true, force: true });
  }
};

// models sometimes wrap json in prose or a code fence
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the reply');
  return JSON.parse(text.slice(start, end + 1));
}
