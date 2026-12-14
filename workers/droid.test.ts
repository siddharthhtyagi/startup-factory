import { describe, expect, it } from 'vitest';
import { describeTool, sourcesOf } from './droid';

describe('#54 sources from web tools', () => {
  it('lists the pages a search returned, without assets or search pages, at most 4', () => {
    const content = 'Results: https://www.reddit.com/r/restaurantowners/comments/1/tips/, https://a.com/x.png, https://www.google.com/search?q=x https://b.com/a https://c.com/b https://d.com/c https://e.com/d';
    expect(sourcesOf('WebSearch', content)).toEqual(['https://www.reddit.com/r/restaurantowners/comments/1/tips/', 'https://b.com/a', 'https://c.com/b', 'https://d.com/c']);
    expect(sourcesOf('Read', content)).toEqual([]);
  });
  it('reads the real query out of a research script, not its tool discovery', () => {
    const code = 'await tools.ToolSearch({query:"select:tools.WebSearch,tools.FetchUrl"}); const r = await tools.WebSearch({query:"tip pool disputes reddit"});';
    expect(describeTool('Script', { code })).toBe('Searching the web: tip pool disputes reddit');
    expect(describeTool('Script', { code: 'await tools.FetchUrl({url:"https://7shifts.com/blog/tips"})' })).toBe('Reading: https://7shifts.com/blog/tips');
  });
  it('names the query even when the search input uses another key', () => {
    expect(describeTool('WebSearch', { search_term: 'tip pool software complaints' })).toBe('Searching the web: tip pool software complaints');
  });
});

describe('#54 queries, never code', () => {
  it('names the queries a research script loops over', () => {
    const code = 'await tools.ToolSearch({query:"select:tools.WebSearch,tools.FetchUrl"}); const qs=["reddit tip pool dispute manager","restaurant tip pool Department of Labor"]; for (const q of qs) { const r = await tools.WebSearch({query:q}); }';
    expect(describeTool('Script', { code })).toBe('Searching the web: reddit tip pool dispute manager · restaurant tip pool Department of Labor');
    expect(describeTool('Script', { code })).not.toMatch(/await|const|select:/);
  });
});
