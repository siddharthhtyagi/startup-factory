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

describe('#54 live steps from a real research run', () => {
  // tool-call inputs captured from a Factory droid run (Promise.allSettled over two searches)
  it('names both queries of a parallel search script and each inner search', () => {
    const script = 'await tools.ToolSearch({query:"select:tools.WebSearch,tools.FetchUrl"});\nconst r = await Promise.allSettled([\n tools.WebSearch({query:"why food robotics startups fail kitchen robot shutdown", numResults:5}),\n tools.WebSearch({query:"bananas ripening spoilage shelf life waste problem", numResults:5})\n]);\nr.forEach((x,i)=>text(`## ${i}`));';
    expect(describeTool('Script', { script })).toBe('Searching the web: why food robotics startups fail kitchen robot shutdown · bananas ripening spoilage shelf life waste problem');
    expect(describeTool('WebSearch', { query: 'bananas ripening spoilage shelf life waste problem', numResults: 5 })).toBe('Searching the web: bananas ripening spoilage shelf life waste problem');
    expect(describeTool('FetchUrl', { url: 'https://digitalfoodlab.com/food-robot-startups-fail/' })).toBe('Reading: https://digitalfoodlab.com/food-robot-startups-fail/');
  });
});
