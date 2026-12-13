/**
 * #50 Agent prompts live in prompts/<profile>.md. `{{name}}` placeholders are filled from `vars`;
 * a missing value or a placeholder left over is an error, so a prompt never ships half-filled.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const PROMPTS_DIR = resolve(import.meta.dirname, '..', 'prompts');
const PLACEHOLDER = /\{\{\s*([\w-]+)\s*\}\}/g;

export function fillPrompt(template: string, vars: Record<string, string>): string {
  const missing = [...template.matchAll(PLACEHOLDER)].map((m) => m[1]).filter((k) => !(k in vars));
  if (missing.length) throw new Error(`prompt is missing values for: ${[...new Set(missing)].join(', ')}`);
  // one pass, so text inside a value (e.g. evidence containing "{{x}}") is never expanded
  return template.replace(PLACEHOLDER, (_, k: string) => vars[k]).trim();
}

const cache = new Map<string, string>();
export function promptTemplate(name: string, dir = PROMPTS_DIR): string {
  if (!/^[\w-]+$/.test(name)) throw new Error(`bad prompt name: ${name}`);
  const path = resolve(dir, `${name}.md`);
  if (!cache.has(path)) cache.set(path, readFileSync(path, 'utf8'));
  return cache.get(path)!;
}

export const loadPrompt = (name: string, vars: Record<string, string> = {}) => fillPrompt(promptTemplate(name), vars);
