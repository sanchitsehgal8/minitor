import { describe, expect, it } from 'vitest';
import { filterIncidentalSingleWordMatches, normalizeQuery, queryTerms, type WebSearchResult } from '@/lib/privacy/web-search';

describe('web search query processing', () => {
  it('normalizes unicode forms, controls, and repeated whitespace', () => {
    expect(normalizeQuery('  Ｒｅａｃｔ\n\u0000 hooks  ')).toBe('React hooks');
  });

  it('caps long input before it reaches provider APIs', () => {
    expect(normalizeQuery('a'.repeat(500))).toHaveLength(240);
  });

  it('extracts unique searchable terms from natural language', () => {
    expect(queryTerms('How do I learn JavaScript and JavaScript hooks?')).toEqual(['learn', 'javascript', 'hooks']);
  });

  it('handles punctuation-only and stop-word-only queries', () => {
    expect(queryTerms('...!?')).toEqual([]);
    expect(queryTerms('what is it')).toEqual([]);
  });

  it('drops one-word matches that appear only incidentally in a snippet', () => {
    const results: WebSearchResult[] = [
      { title: 'Michael (Glee)', url: 'https://en.wikipedia.org/wiki/Michael_(Glee)', description: 'A quoted social media post said crazyyyy.', source: 'en.wikipedia.org', providers: ['wikipedia'], score: 0.8 },
      { title: 'Crazyyyy example page', url: 'https://example.org/crazyyyy', description: 'About crazyyyy.', source: 'example.org', providers: ['wiby'], score: 0.5 },
    ];
    expect(filterIncidentalSingleWordMatches(results, 'crazyyyy').map((result) => result.title)).toEqual(['Crazyyyy example page']);
  });
});
