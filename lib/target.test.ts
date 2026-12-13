import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { outOfScopePaths } from './coordinator/rules';
import { DEFAULT_TARGET, getTarget, parseTarget, targetBlock, type Target } from './target';
import { setupScript, trustedPaths, verifyCommand } from './verification/verify';

const md = (block: string) => `---\nid: company\nsynthetic: true\n${block}---\n# Co\n\ntarget: not front matter\n`;
const other: Target = { repo: 'acme/shop', product_path: 'apps/web/', acceptance_path: 'qa/acceptance/', integration_branch: 'staging' };

describe('target config (#47)', () => {
  it('the committed company.md declares the sample target', () => {
    const real = readFileSync(resolve(import.meta.dirname, '../workspace/company/company.md'), 'utf8');
    expect(parseTarget(real)).toEqual(DEFAULT_TARGET);
    expect(getTarget(resolve(import.meta.dirname, '..'))).toEqual(DEFAULT_TARGET);
  });

  it('reads the nested target block and stops at the next top-level key', () => {
    const text = md('target:\n  repo: acme/shop\n  product_path: "apps/web/"\n  acceptance_path: qa/acceptance/\n  integration_branch: staging\nowner: x\n');
    expect(targetBlock(text)).toEqual({ repo: 'acme/shop', product_path: 'apps/web/', acceptance_path: 'qa/acceptance/', integration_branch: 'staging' });
    expect(parseTarget(text)).toEqual(other);
  });

  it('no target block means the default sample target', () => {
    expect(parseTarget(md(''))).toEqual(DEFAULT_TARGET);
    expect(parseTarget('# no front matter')).toEqual(DEFAULT_TARGET);
  });

  it.each([
    ['integration_branch: main', /never main/],
    ['product_path: ../outside/', /"\.\."/],
    ['product_path: /abs/', /repo-relative/],
    ['product_path: demo-product', /repo-relative/],
    ['product_path: "x/; rm -rf /"', /repo-relative/],
    ['acceptance_path: demo-product/tests/', /outside product_path/],
  ])('refuses %s', (line, err) => {
    const fields = { repo: 'a/b', product_path: 'demo-product/', acceptance_path: 'tests/acceptance/', integration_branch: 'product' } as Record<string, string>;
    const [k, v] = line.split(': ');
    fields[k] = v;
    const block = 'target:\n' + Object.entries(fields).map(([a, b]) => `  ${a}: ${b}\n`).join('');
    expect(() => parseTarget(md(block))).toThrow(err);
  });

  it('scope check, verify command and trusted paths follow the target', () => {
    expect(outOfScopePaths(['apps/web/a.ts', 'demo-product/a.ts', 'qa/acceptance/x.test.ts'], other)).toEqual(['demo-product/a.ts', 'qa/acceptance/x.test.ts']);
    expect(verifyCommand(other)).toBe('npx vitest run qa/acceptance && cd apps/web && npm test');
    expect(trustedPaths(other)).toEqual(['qa', 'vitest.config.ts']);
    const s = setupScript({ branch: 'sf/x', sha: 'a'.repeat(40), trustedRef: 'main', vitestVersion: '5' }, trustedPaths(other));
    expect(s).toContain('rm -rf qa vitest.config.ts');
  });

  it('defaults reproduce the previous hardcoded behaviour', () => {
    expect(verifyCommand(DEFAULT_TARGET)).toBe('npx vitest run tests/acceptance && cd demo-product && npm test');
    expect(trustedPaths(DEFAULT_TARGET)).toEqual(['tests', 'vitest.config.ts']);
  });
});
