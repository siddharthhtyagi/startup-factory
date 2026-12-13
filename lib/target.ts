/**
 * #47 Target config: which repo and product path the factory works on. Read once from the
 * `target:` block in workspace/company/company.md's front matter, zod-validated. The retail
 * incident app is only the default sample target.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

// repo-relative directory: "a/b/", no leading slash, no "..", shell-safe characters only
const RelDir = z
  .string()
  .regex(/^(?:[\w.-]+\/)+$/, 'a repo-relative directory ending in "/", e.g. demo-product/')
  .refine((p) => !p.split('/').some((s) => s === '..' || s === '.'), 'no "." or ".." segments');

export const Target = z
  .object({
    repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'owner/name'),
    product_path: RelDir,
    acceptance_path: RelDir,
    integration_branch: z.string().regex(/^[\w./-]+$/).refine((b) => b !== 'main', 'never main: main runs and deploys the orchestrator'),
  })
  .refine((t) => !t.acceptance_path.startsWith(t.product_path), {
    message: 'acceptance_path must be outside product_path, or the coding agent could edit the trusted tests',
    path: ['acceptance_path'],
  });
export type Target = z.infer<typeof Target>;

export const DEFAULT_TARGET: Target = {
  repo: 'siddharthhtyagi/startup-factory',
  product_path: 'demo-product/',
  acceptance_path: 'tests/acceptance/',
  integration_branch: 'product',
};

export const COMPANY_FILE = 'workspace/company/company.md';

/**
 * The `target:` block of a markdown file's front matter (two-space indented `key: value` lines).
 * Returns undefined when there is no such block.
 */
export function targetBlock(markdown: string): Record<string, string> | undefined {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1];
  if (!front) return undefined;
  const lines = front.split(/\r?\n/);
  const start = lines.findIndex((l) => /^target:\s*$/.test(l));
  if (start < 0) return undefined;
  const out: Record<string, string> = {};
  for (const line of lines.slice(start + 1)) {
    if (!/^\s+\S/.test(line)) break; // block ends at the next top-level key
    const m = /^\s+([\w-]+):\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}

/** Parses and validates a company.md. No target block means the default sample target. */
export function parseTarget(markdown: string): Target {
  const block = targetBlock(markdown);
  if (!block) return DEFAULT_TARGET;
  const r = Target.safeParse(block);
  if (!r.success) throw new Error(`invalid target in ${COMPANY_FILE}: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return r.data;
}

let cached: Target | undefined;

/** Loaded once per process. A missing company file (e.g. in the deployed dashboard) means the default. */
export function getTarget(root = process.cwd()): Target {
  if (cached) return cached;
  let md: string | undefined;
  try {
    md = readFileSync(resolve(root, COMPANY_FILE), 'utf8');
  } catch {
    md = undefined;
  }
  cached = md === undefined ? DEFAULT_TARGET : parseTarget(md);
  return cached;
}

/** product_path without its trailing slash, for cwd and `cd`. */
export const productDir = (t: Target) => t.product_path.replace(/\/$/, '');
export const acceptanceDir = (t: Target) => t.acceptance_path.replace(/\/$/, '');
export const repoUrl = (t: Target) => `https://github.com/${t.repo}.git`;
