/**
 * Address-bar search.
 *
 * Queries are rendered in MiniTor's own results view. Provider APIs return
 * structured result data, so framing rules no longer decide whether search
 * works. Provider choice is passed to the API route for scoped searches.
 */

export type SearchEngine = {
  readonly id: string;
  readonly name: string;
  /** Query is appended URL-encoded. */
  readonly prefix: string;
  /** Whether results render inside the shell's iframe (verified, not assumed). */
  readonly embeds: boolean;
  readonly blurb: string;
};

export const SEARCH_ENGINES: readonly SearchEngine[] = [
  {
    id: 'all',
    name: 'All sources',
    prefix: 'https://minitor.local/search?provider=all&q=',
    embeds: true,
    blurb: 'Combines Brave Search, Marginalia, Wiby, and Wikipedia when configured and available.',
  },
  {
    id: 'brave',
    name: 'Brave Search',
    prefix: 'https://minitor.local/search?provider=brave&q=',
    embeds: true,
    blurb: 'Broad independent web index. Configure BRAVE_SEARCH_API_KEY to enable it.',
  },
  {
    id: 'marginalia',
    name: 'Marginalia',
    prefix: 'https://minitor.local/search?provider=marginalia&q=',
    embeds: true,
    blurb: 'Independent index that favours small, non-commercial pages.',
  },
  {
    id: 'wiby',
    name: 'Wiby',
    prefix: 'https://minitor.local/search?provider=wiby&q=',
    embeds: true,
    blurb: 'Hand-curated index of lightweight pages.',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    prefix: 'https://minitor.local/search?provider=wikipedia&q=',
    embeds: true,
    blurb: 'Searches Wikipedia directly.',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    prefix: 'https://duckduckgo.com/?q=',
    embeds: false,
    blurb: 'Refuses framing — opens in a real browser tab.',
  },
];

export const DEFAULT_ENGINE_ID = 'all';

export function engineById(id: string): SearchEngine {
  // Falling back to the default keeps a stale or hand-edited id from making the
  // address bar unusable.
  return (
    SEARCH_ENGINES.find((engine) => engine.id === id) ??
    SEARCH_ENGINES.find((engine) => engine.id === DEFAULT_ENGINE_ID) ??
    SEARCH_ENGINES[0]!
  );
}

/** The URL that searches `query` on `engine`. */
export function searchUrl(query: string, engineId: string = DEFAULT_ENGINE_ID): string {
  return `${engineById(engineId).prefix}${encodeURIComponent(query)}`;
}

/**
 * Recovers the query from a search-engine URL, whichever engine produced it.
 *
 * Used by the framing-refusal screen: if the page that refused was itself a
 * search, the useful recovery is "run that same search somewhere that works",
 * not "go back to the start page and retype it".
 */
export function queryFromSearchUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'minitor.local' && url.pathname === '/search') return url.searchParams.get('q')?.trim() || null;
  const isSearchHost = SEARCH_ENGINES.some((engine) => {
    try {
      return new URL(engine.prefix).hostname.toLowerCase().replace(/^www\./, '') === host;
    } catch {
      return false;
    }
  });
  if (!isSearchHost) return null;

  for (const key of ['q', 'query', 'search']) {
    const value = url.searchParams.get(key)?.trim();
    if (value) return value;
  }
  return null;
}

/** Engines whose results actually render inside the shell. */
export const EMBEDDABLE_ENGINES: readonly SearchEngine[] = SEARCH_ENGINES.filter(
  (engine) => engine.embeds,
);
