// one fresh factory session per task, run in an empty temp folder so it only sees the prompt
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AutonomyLevel, DroidMessageType, createSession } from '@factory/droid-sdk/node';

// web: allow read only tools like web search. cwd: run inside a real folder instead of an empty one
export type AskOptions = { web?: boolean; cwd?: string; onStep?: (step: string) => void };
export type Ask = (prompt: string, opts?: AskOptions) => Promise<string>;

export const askDroid: Ask = async (prompt, opts = {}) => {
  if (!process.env.FACTORY_API_KEY?.trim()) throw new Error('FACTORY_API_KEY is not set');
  const cwd = opts.cwd ?? mkdtempSync(join(tmpdir(), 'sf-'));
  const modelId = process.env.DROID_MODEL?.trim();
  const session = await createSession({ cwd, ...(modelId && { modelId }), ...(opts.web && { autonomyLevel: AutonomyLevel.Low }) });
  try {
    let text = '';
    for await (const msg of session.stream(prompt)) {
      if (msg.type === DroidMessageType.Assistant) text += msg.text;
      if (msg.type === DroidMessageType.ToolCall) opts.onStep?.(describeTool(msg.name, msg.input));
      if (msg.type === DroidMessageType.Result && !msg.success) throw new Error(msg.error?.message ?? msg.subtype);
    }
    return text;
  } finally {
    await session.close();
    if (!opts.cwd) rmSync(cwd, { recursive: true, force: true });
  }
};

// one short line per tool call, so the founder can follow along
function describeTool(name: string, input: unknown) {
  const i = (input ?? {}) as Record<string, unknown>;
  const arg = i.query ?? i.url ?? i.file_path ?? i.path ?? i.pattern ?? i.command ?? '';
  const label: Record<string, string> = { WebSearch: 'Searching the web', FetchUrl: 'Reading', Read: 'Reading file', LS: 'Listing folder', Grep: 'Searching code', Glob: 'Finding files' };
  return `${label[name] ?? name}${arg ? `: ${String(arg).slice(0, 120)}` : ''}`;
}

// models sometimes wrap json in prose or a code fence
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the reply');
  return JSON.parse(text.slice(start, end + 1));
}
