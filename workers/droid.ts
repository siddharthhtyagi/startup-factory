// one fresh factory session per task, run in an empty temp folder so it only sees the prompt
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AutonomyLevel, DroidMessageType, createSession } from '@factory/droid-sdk/node';

// web: allow read only tools like web search. cwd: run inside a real folder instead of an empty one
export type AskOptions = { web?: boolean; cwd?: string; onStep?: (step: string) => void };
export type Ask = (prompt: string, opts?: AskOptions) => Promise<string>;

/** the Factory API sometimes reports itself busy for a moment. these errors are worth waiting out, not failing on */
export const isTransient = (e: unknown) =>
  /temporarily unavailable|unreachable|timed out|too many|rate.?limit|try again|ECONNRESET|ETIMEDOUT|socket hang up|\b50[234]\b/i.test(e instanceof Error ? e.message : String(e));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const BACKOFF_MS = [10_000, 30_000, 60_000];

// a busy API waits and retries (10s, 30s, 60s, plus jitter so parallel agents do not retry in lockstep)
export const askDroid: Ask = async (prompt, opts = {}) => {
  for (let i = 0; ; i++) {
    try {
      return await askOnce(prompt, opts);
    } catch (error) {
      if (!isTransient(error) || i >= BACKOFF_MS.length) throw error;
      opts.onStep?.(`Factory API busy, waiting ${BACKOFF_MS[i] / 1000}s and trying again`);
      await sleep(BACKOFF_MS[i] + Math.random() * 5_000);
    }
  }
};

const askOnce: Ask = async (prompt, opts = {}) => {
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

// one short line per tool call, so the founder can follow along.
// some models call tools through a Script tool, so look inside its input for the real call
const LABEL: Record<string, string> = { WebSearch: 'Searching the web', FetchUrl: 'Reading', Read: 'Reading file', LS: 'Listing folder', Grep: 'Searching code', Glob: 'Finding files' };
export function describeTool(name: string, input: unknown) {
  const raw = JSON.stringify(input ?? {});
  const inner = raw.match(/\b(WebSearch|FetchUrl|Read|LS|Grep|Glob)\b/)?.[1];
  const tool = name === 'Script' && inner ? inner : name;
  const arg = raw.match(/\\?"(?:query|url|file_path|path|pattern)\\?"\s*:\s*\\?"([^"\\]{3,160})/)?.[1] ?? raw.match(/https?:\/\/[^\s"'\\]+/)?.[0];
  if (tool === 'Script' && !arg) return 'Running a research script';
  return `${LABEL[tool] ?? tool}${arg ? `: ${arg.slice(0, 120)}` : ''}`;
}

// models sometimes wrap json in prose or a code fence
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the reply');
  return JSON.parse(text.slice(start, end + 1));
}
