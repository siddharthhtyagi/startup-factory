import type { Note, Team } from './notes';

// #54 an idea's docs: every finished note's result, split cleanly by team, oldest first
export type DocSection = { team: Team; label: string; blurb: string; docs: { id: string; title: string; agent: string | null; text: string; at: string }[] };

const SECTIONS: { team: Team; label: string; blurb: string }[] = [
  { team: 'customer', label: 'Customer development', blurb: 'Who has the problem, what they say about it, the market, and why it could fail.' },
  { team: 'product', label: 'Product development', blurb: 'What to build first, the plan, and the code the engineer wrote.' },
  { team: 'verification', label: 'Verification', blurb: 'Tests run on what was built.' },
  { team: 'founder', label: 'Your decisions', blurb: 'Questions the agents asked you, and your answers.' },
];

export function docsOf(notes: Note[]): DocSection[] {
  return SECTIONS.map((s) => ({
    ...s,
    docs: notes
      .filter((n) => n.team === s.team && n.column === 'done' && n.result?.trim())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((n) => ({ id: n.id, title: n.title, agent: n.agent, text: n.result!.trim(), at: n.createdAt })),
  })).filter((s) => s.docs.length > 0);
}

/** the whole set as one markdown file, for export */
export function docsMarkdown(idea: string, sections: DocSection[]): string {
  const parts = [`# ${idea}`, ''];
  for (const s of sections) {
    parts.push(`## ${s.label}`, '', `_${s.blurb}_`, '');
    for (const d of s.docs) parts.push(`### ${d.title}`, d.agent ? `_by ${d.agent}_` : '', '', d.text, '');
  }
  return parts.join('\n');
}
