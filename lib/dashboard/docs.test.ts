import { describe, expect, it } from 'vitest';
import { docsMarkdown, docsOf } from './docs';
import type { Note } from './notes';

const n = (o: Partial<Note>): Note => ({ id: 'x', team: 'customer', column: 'done', title: 't', body: '', capability: '', agent: null, from: null, state: 'completed', result: 'r', createdAt: '1', ...o });

describe('idea docs', () => {
  it('splits finished results by team, oldest first, skipping unfinished ones', () => {
    const s = docsOf([
      n({ id: 'p', team: 'product', title: 'Plan', createdAt: '2' }),
      n({ id: 'c2', team: 'customer', title: 'Later', createdAt: '3' }),
      n({ id: 'c1', team: 'customer', title: 'Earlier', createdAt: '1' }),
      n({ id: 'w', team: 'customer', column: 'doing', title: 'Working' }),
    ]);
    expect(s.map((x) => x.label)).toEqual(['Customer development', 'Product development']);
    expect(s[0].docs.map((d) => d.title)).toEqual(['Earlier', 'Later']);
  });

  it('exports one markdown file with a heading per team', () => {
    const md = docsMarkdown('Tip pool', docsOf([n({ title: 'Interviews', result: 'They hate paper.' })]));
    expect(md).toContain('# Tip pool');
    expect(md).toContain('## Customer development');
    expect(md).toContain('### Interviews');
    expect(md).toContain('They hate paper.');
  });
});
