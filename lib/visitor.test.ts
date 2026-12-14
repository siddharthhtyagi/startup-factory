import { describe, expect, it } from 'vitest';
import { addProject, onlyMine, parseProjects } from './visitor';

describe('visitor projects', () => {
  it('reads nothing from a missing or broken cookie', () => {
    expect(parseProjects(undefined)).toEqual([]);
    expect(parseProjects('not json')).toEqual([]);
    expect(parseProjects('[{"ref":1}]')).toEqual([]);
  });

  it('puts the newest idea first, once, and caps the list', () => {
    let list = addProject([], { ref: 'a', title: 'first', at: '1' });
    list = addProject(list, { ref: 'b', title: 'second', at: '2' });
    list = addProject(list, { ref: 'a', title: 'first again', at: '3' });
    expect(list.map((p) => p.ref)).toEqual(['a', 'b']);
    for (let i = 0; i < 20; i++) list = addProject(list, { ref: `x${i}`, title: 't', at: '4' });
    expect(list).toHaveLength(12);
  });

  it('shortens long titles and round-trips through the cookie', () => {
    const list = addProject([], { ref: 'a', title: 'x'.repeat(200), at: '1' });
    expect(list[0].title.length).toBeLessThanOrEqual(90);
    expect(parseProjects(JSON.stringify(list))).toEqual(list);
  });

  it('lists only ideas this browser pitched, plus the demo and the open idea', () => {
    const groups = ['mine', 'theirs', 'demo', 'shared'].map((ref) => ({ ref }));
    const projects = [{ ref: 'mine', title: 't', at: '1' }];
    expect(onlyMine(groups, [], [])).toEqual([]);
    expect(onlyMine(groups, projects).map((g) => g.ref)).toEqual(['mine']);
    expect(onlyMine(groups, projects, ['demo', undefined, 'shared']).map((g) => g.ref)).toEqual(['mine', 'demo', 'shared']);
  });
});
