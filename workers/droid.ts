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
      // #54 the sites a search or read actually returned, so the founder can check the sources
      if (msg.type === DroidMessageType.ToolResult && !msg.isError) sourcesOf(msg.toolName, msg.content).forEach((u) => opts.onStep?.(`Found: ${u}`));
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
  let raw = JSON.stringify(input ?? {});
  // inside a Script, look only at the real web or file call, not tool discovery
  const call = raw.match(/tools\.(WebSearch|FetchUrl|Read|LS|Grep|Glob)\s*\(/);
  if (name === 'Script' && call) raw = raw.slice(call.index);
  const inner = call?.[1] ?? raw.match(/\b(WebSearch|FetchUrl|Read|LS|Grep|Glob)\b/)?.[1];
  const tool = name === 'Script' && inner ? inner : name;
  // a research script loops over its own list of queries: name those, never the code
  if (name === 'Script' && tool === 'WebSearch') {
    const qs = queriesIn(input);
    if (qs.length) return `Searching the web: ${qs.slice(0, 3).join(' · ')}`.slice(0, 240);
  }
  const arg =
    raw.match(/\\?"?\b(?:query|url|file_path|path|pattern)\\?"?\s*:\s*\\?["'`](?!select:)([^"'`\\]{3,160})/)?.[1] ??
    raw.match(/https?:\/\/[^\s"'\\]+/)?.[0] ??
    (tool === 'WebSearch' && name !== 'Script' ? firstString(input) : undefined);
  if (tool === 'Script') return 'Running a research script';
  return `${LABEL[tool] ?? tool}${arg ? `: ${arg.slice(0, 120)}` : ''}`;
}

const firstString = (v: unknown): string | undefined =>
  typeof v === 'string' ? (v.trim().length > 2 ? v.trim() : undefined) : Array.isArray(v) ? v.map(firstString).find(Boolean) : v && typeof v === 'object' ? Object.values(v).map(firstString).find(Boolean) : undefined;

/** the plain-language search strings in a script: quoted, several words, no code, no tool names */
export function queriesIn(input: unknown): string[] {
  const texts: string[] = [];
  const walk = (v: unknown): void => {
    if (typeof v === 'string') texts.push(v);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(input);
  const strs = texts.flatMap((t) => [...t.matchAll(/(["'`])([^"'`\n]{6,140})\1/g)].map((m) => m[2].trim()));
  return [...new Set(strs.filter((q) => /\s/.test(q) && !/^https?:|select:|tools\.|[{}();=]|=>/.test(q)))];
}

/** up to 4 distinct page urls from a web search or page read (search engines and assets are not sources) */
export function sourcesOf(toolName: string, content: unknown): string[] {
  if (!/WebSearch|FetchUrl|Script/.test(toolName)) return [];
  const urls = (JSON.stringify(content ?? '').match(/https?:\/\/[^\s"'\\)<>\]]+/g) ?? []).map((u) => u.replace(/[.,;]+$/, ''));
  const keep = urls.filter((u) => !/\.(png|jpe?g|gif|svg|webp|ico|css|js)(\?|$)/i.test(u) && !/(google|bing|duckduckgo)\.com\/search/.test(u));
  return [...new Set(keep)].slice(0, 4);
}

// models sometimes wrap json in prose or a code fence
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in the reply');
  return JSON.parse(text.slice(start, end + 1));
}
