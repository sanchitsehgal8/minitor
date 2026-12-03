export type SearchProvider = 'brave' | 'marginalia' | 'wiby' | 'wikipedia';

export type WebSearchResult = {
  title: string;
  url: string;
  description: string;
  source: string;
  providers: SearchProvider[];
  score: number;
};

export type ProviderStatus = { provider: SearchProvider; ok: boolean; count: number; error?: string; suggestion?: string };
type ProviderResponse = { results: WebSearchResult[]; suggestion?: string };

export function normalizeQuery(input: string): string {
  return input.normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
}

export function queryTerms(query: string): string[] {
  const stop = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'do', 'for', 'from', 'how', 'i', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'to', 'was', 'what', 'when', 'where', 'which', 'who', 'why', 'with']);
  return [...new Set(normalizeQuery(query).toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((term) => !stop.has(term));
}

function hasQueryTerm(text: string, term: string): boolean {
  const tokens: string[] = text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.includes(term)) return true;
  // Match ordinary singular/plural forms without substring matches such as
  // `cat` inside `education` or `art` inside `earth`.
  const singular = term.endsWith('ies') && term.length > 4
    ? `${term.slice(0, -3)}y`
    : term.endsWith('es') && /(ches|shes|xes|zes|sses)$/.test(term)
      ? term.slice(0, -2)
      : term.endsWith('s') && !/(ss|us|is|ws|ics)$/.test(term)
        ? term.slice(0, -1)
        : null;
  if (singular && tokens.includes(singular)) return true;
  const plural = term.endsWith('y') && term.length > 2
    ? `${term.slice(0, -1)}ies`
    : /(s|x|z|ch|sh)$/.test(term)
      ? `${term}es`
      : `${term}s`;
  return tokens.includes(plural);
}

function normalizedText(text: string): string {
  return text.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
}

function stripHtml(text: string): string {
  return decodeEntities(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|#39);/gi, (entity, code: string) => {
    if (code[0] === '#') {
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : entity;
    }
    return ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', '#39': "'" } as Record<string, string>)[code.toLowerCase()] ?? entity;
  });
}

function cleanResult(raw: { title?: unknown; url?: unknown; description?: unknown; source?: unknown }, provider: SearchProvider): WebSearchResult | null {
  if (typeof raw.title !== 'string' || typeof raw.url !== 'string') return null;
  try {
    const url = new URL(raw.url);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const title = stripHtml(raw.title).slice(0, 300);
    if (!title) return null;
    const description = stripHtml(typeof raw.description === 'string' ? raw.description : '').slice(0, 600);
    return { title, url: url.href, description, source: url.hostname.replace(/^www\./, ''), providers: [provider], score: 0 };
  } catch { return null; }
}

const API_TIMEOUT_MS = 5500;
async function getJson(url: URL, headers?: HeadersInit): Promise<unknown> {
  const response = await fetch(url, { headers: { 'User-Agent': 'MiniTor/1.0 (web search; https://github.com/minitor)', ...headers }, signal: AbortSignal.timeout(API_TIMEOUT_MS), cache: 'no-store' });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  return response.json();
}

async function searchMarginalia(query: string, page: number): Promise<ProviderResponse> {
  const url = new URL('https://api2.marginalia-search.com/search');
  url.searchParams.set('query', query); url.searchParams.set('count', '30'); url.searchParams.set('page', String(page)); url.searchParams.set('dc', '3');
  const apiKey = process.env.MARGINALIA_API_KEY || 'public';
  const data = await getJson(url, { 'API-Key': apiKey });
  const rows = (data as { results?: unknown }).results;
  if (!Array.isArray(rows)) throw new Error('Provider returned an unexpected response');
  const results = rows.map((row, index) => {
    const item = row as Record<string, unknown>;
    const result = cleanResult({ title: item.title, url: item.url, description: item.description }, 'marginalia');
    if (result) result.score = 0.06 / Math.sqrt(index + 1);
    return result;
  }).filter((x): x is WebSearchResult => x !== null);
  return { results };
}

async function searchWiby(query: string, page: number): Promise<ProviderResponse> {
  const url = new URL('https://wiby.me/json/'); url.searchParams.set('q', query); if (page > 1) url.searchParams.set('p', String(page));
  const data = await getJson(url);
  if (!Array.isArray(data)) throw new Error('Provider returned an unexpected response');
  const results = data.map((row, index) => {
    const item = row as Record<string, unknown>;
    const result = cleanResult({ title: item.Title, url: item.URL, description: item.Description || item.Snippet }, 'wiby');
    if (result) result.score = 0.06 / Math.sqrt(index + 1);
    return result;
  }).filter((x): x is WebSearchResult => x !== null);
  return { results };
}

async function searchBrave(query: string, page: number): Promise<ProviderResponse> {
  const apiKey = process.env.BRAVE_SEARCH_API_KEY;
  if (!apiKey) throw new Error('Brave Search is not configured');
  const url = new URL('https://api.search.brave.com/res/v1/web/search');
  url.searchParams.set('q', query);
  url.searchParams.set('count', '20');
  if (page > 1) url.searchParams.set('offset', String(Math.min(page - 1, 9)));
  const data = await getJson(url, { 'X-Subscription-Token': apiKey, Accept: 'application/json' });
  const rows = (data as { web?: { results?: unknown } }).web?.results;
  if (!Array.isArray(rows)) throw new Error('Provider returned an unexpected response');
  const results = rows.map((row, index) => {
    const item = row as Record<string, unknown>;
    const result = cleanResult({ title: item.title, url: item.url, description: item.description }, 'brave');
    if (result) result.score = 0.14 / Math.sqrt(index + 1);
    return result;
  }).filter((x): x is WebSearchResult => x !== null);
  return { results };
}

async function searchWikipedia(query: string, page: number): Promise<ProviderResponse> {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  for (const [key, value] of Object.entries({ action: 'query', format: 'json', utf8: '1', list: 'search', srnamespace: '0', srprop: 'snippet', srlimit: '20', sroffset: String((page - 1) * 20), srsearch: query })) url.searchParams.set(key, value);
  let data = await getJson(url);
  let rows = (data as { query?: { search?: unknown } }).query?.search;
  const suggestion = (data as { query?: { searchinfo?: { suggestion?: unknown } } }).query?.searchinfo?.suggestion;
  let corrected: string | undefined;
  if ((!Array.isArray(rows) || rows.length === 0) && typeof suggestion === 'string' && suggestion.trim() && suggestion.toLocaleLowerCase() !== query.toLocaleLowerCase()) {
    corrected = suggestion.trim();
    url.searchParams.set('srsearch', corrected);
    data = await getJson(url);
    rows = (data as { query?: { search?: unknown } }).query?.search;
  }
  if (!Array.isArray(rows)) throw new Error('Provider returned an unexpected response');
  const results = rows.map((row, index) => {
    const item = row as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title : '';
    const result = cleanResult({ title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, description: item.snippet }, 'wikipedia');
    if (result) result.score = 0.06 / Math.sqrt(index + 1);
    return result;
  }).filter((x): x is WebSearchResult => x !== null);
  return { results, ...(corrected ? { suggestion: corrected } : {}) };
}

const providers: Record<SearchProvider, (query: string, page: number) => Promise<ProviderResponse>> = {
  brave: searchBrave, marginalia: searchMarginalia, wiby: searchWiby, wikipedia: searchWikipedia,
};

const configuredProviders: SearchProvider[] = ['marginalia', 'wiby', 'wikipedia'];
if (process.env.BRAVE_SEARCH_API_KEY) configuredProviders.unshift('brave');

function relevance(result: WebSearchResult, query: string): number {
  const terms = queryTerms(query);
  if (!terms.length) return 0;
  const title = normalizedText(result.title);
  const description = normalizedText(result.description);
  const queryText = normalizedText(query);
  const text = `${title} ${description}`;
  const matchedTitle = terms.filter((term) => hasQueryTerm(title, term)).length;
  const matched = terms.filter((term) => hasQueryTerm(text, term)).length;
  const coverage = matched / terms.length;
  const titleCoverage = matchedTitle / terms.length;
  const exactTitle = title === queryText ? 0.9 : 0;
  const titlePhrase = queryText.length > 2 && title.includes(queryText) ? 0.3 : 0;
  const descriptionPhrase = queryText.length > 2 && description.includes(queryText) ? 0.08 : 0;
  const titleWords = title.match(/[\p{L}\p{N}]+/gu) ?? [];
  // When a result is the canonical page for the query's entity and its snippet
  // confirms the remaining terms, prefer it to a longer guide/outline title.
  const canonicalEntity = terms.length > 1 && coverage === 1 && titleWords.length === 1 && terms.includes(titleWords[0]!) ? 0.18 : 0;
  const sourceQuality = /\.gov$|\.edu$|wikipedia\.org$|developer\.mozilla\.org$|rfc-editor\.org$/.test(result.source) ? 0.08 : 0;
  const providerVotes = Math.min(result.providers.length, 3) * 0.035;
  return exactTitle + titlePhrase + descriptionPhrase + coverage * 0.52 + titleCoverage * 0.28 + canonicalEntity + sourceQuality + providerVotes;
}

export function rankAndMerge(results: WebSearchResult[], query: string): WebSearchResult[] {
  const merged = new Map<string, WebSearchResult>();
  const titleKeys = new Map<string, string>();
  for (const result of results) {
    const canonical = new URL(result.url);
    canonical.hash = '';
    for (const key of [...canonical.searchParams.keys()]) {
      if (/^(utm_.+|gclid|fbclid|ref_src|mc_cid|mc_eid)$/i.test(key)) canonical.searchParams.delete(key);
    }
    canonical.searchParams.sort();
    canonical.hostname = canonical.hostname.toLowerCase().replace(/^www\./, '');
    if (canonical.pathname !== '/') canonical.pathname = canonical.pathname.replace(/\/$/, '');
    const urlKey = canonical.href;
    const titleKey = `${result.source}:${result.title.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
    const key = titleKeys.get(titleKey) ?? urlKey;
    const previous = merged.get(key);
    if (previous) {
      previous.providers = [...new Set([...previous.providers, ...result.providers])];
      if (result.description.length > previous.description.length) previous.description = result.description;
      previous.score = Math.max(previous.score, result.score);
    } else {
      merged.set(key, { ...result });
      titleKeys.set(titleKey, key);
    }
  }
  return [...merged.values()].map((result) => ({ ...result, score: relevance(result, query) + result.score }))
    .filter((result) => result.score >= 0.20)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export function filterIncidentalSingleWordMatches(results: WebSearchResult[], query: string): WebSearchResult[] {
  const terms = queryTerms(query);
  if (terms.length !== 1) return results;
  return results.filter((result) => hasQueryTerm(result.title, terms[0]!));
}

export async function searchWeb(queryInput: string, provider: SearchProvider | 'all' = 'all', page = 1) {
  const query = normalizeQuery(queryInput);
  if (!query) return { query, results: [], providers: [] as ProviderStatus[], page, hasMore: false };
  const selected: SearchProvider[] = provider === 'all' ? configuredProviders : [provider];
  const run = async (ids: SearchProvider[]) => Promise.all(ids.map(async (id) => {
    try {
      const response = await providers[id](query, page);
      return { id, results: response.results, status: { provider: id, ok: true, count: response.results.length, ...(response.suggestion ? { suggestion: response.suggestion } : {}) } as ProviderStatus };
    }
    catch (error) { return { id, results: [], status: { provider: id, ok: false, count: 0, error: error instanceof Error ? error.message : 'Provider unavailable' } as ProviderStatus }; }
  }));
  let settled = await run(selected);
  // A manually selected index remains the first choice, but sparse indexes
  // should not turn a real query into a dead end. Expand to the other licensed
  // indexes when the selected provider errors or returns fewer than five hits.
  if (provider !== 'all' && settled[0]!.results.length < 5) {
    const fallbacks = configuredProviders.filter((id) => id !== provider);
    settled = [...settled, ...await run(fallbacks)];
  }
  const rankingQuery = settled.find((item) => item.status.suggestion)?.status.suggestion ?? query;
  const ranked = rankAndMerge(settled.flatMap((item) => item.results), rankingQuery);
  // A one-word query is usually a topic/entity search. A page whose title does
  // not mention the word but whose snippet quotes it once is incidental noise.
  const relevant = filterIncidentalSingleWordMatches(ranked, rankingQuery);
  const results = relevant.slice(0, 30);
  return { query, results, providers: settled.map((item) => item.status), page, hasMore: settled.some((item) => item.results.length >= (item.id === 'wikipedia' ? 20 : 10)) };
}
