import { afterEach, describe, expect, it, vi } from 'vitest';
import { filterIncidentalSingleWordMatches, normalizeQuery, queryTerms, rankAndMerge, searchWeb, type WebSearchResult } from '@/lib/privacy/web-search';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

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

  it('ranks exact title matches above pages with only incidental query mentions', () => {
    const results: WebSearchResult[] = [
      { title: 'A discussion that mentions JavaScript and programming', url: 'https://example.org/post', description: 'An unrelated post that mentions JavaScript programming in passing.', source: 'example.org', providers: ['wikipedia'], score: 0.06 },
      { title: 'JavaScript programming language', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript', description: 'JavaScript is a programming language.', source: 'developer.mozilla.org', providers: ['wiby'], score: 0.01 },
    ];

    expect(rankAndMerge(results, 'JavaScript programming language').map((result) => result.title)).toEqual([
      'JavaScript programming language',
      'A discussion that mentions JavaScript and programming',
    ]);
  });

  it('uses the configured Brave web index and normalizes its real result fields', async () => {
    vi.stubEnv('BRAVE_SEARCH_API_KEY', 'test-key');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(input.toString());
      expect(url.origin + url.pathname).toBe('https://api.search.brave.com/res/v1/web/search');
      expect(url.searchParams.get('q')).toBe('MiniTor search engine');
      expect(new Headers(init?.headers).get('X-Subscription-Token')).toBe('test-key');
      return Response.json({ web: { results: Array.from({ length: 5 }, (_, index) => ({
        title: index === 0 ? 'MiniTor search engine' : `Related result ${index}`,
        url: `https://example${index}.org/`,
        description: 'A search result description.',
      })) } });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await searchWeb('MiniTor search engine', 'brave');
    expect(response.results[0]?.title).toBe('MiniTor search engine');
    expect(response.results[0]?.providers).toEqual(['brave']);
    expect(response.providers).toEqual([{ provider: 'brave', ok: true, count: 5 }]);
  });
});
