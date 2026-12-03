'use client';

import { useEffect, useState } from 'react';
import type { NavigateFn } from '@/lib/browser/tabs';
import type { ProviderStatus, SearchProvider, WebSearchResult } from '@/lib/privacy/web-search';
import { SearchIcon, ArrowRightIcon } from '@/components/ui/icons';

type Payload = { query: string; results: WebSearchResult[]; providers: ProviderStatus[]; page: number; hasMore: boolean; error?: string };
const labels: Record<SearchProvider, string> = { brave: 'Brave Search', marginalia: 'Marginalia', wiby: 'Wiby', wikipedia: 'Wikipedia' };

export function SearchResults({ href, onNavigate }: { readonly href: string; readonly onNavigate: NavigateFn }) {
  const parsed = new URL(href, 'https://minitor.local');
  const query = parsed.searchParams.get('q') ?? '';
  const provider = parsed.searchParams.get('provider') ?? 'all';
  const page = Math.max(1, Number(parsed.searchParams.get('page') || '1'));
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError('');
    const params = new URLSearchParams({ q: query, provider, page: String(page) });
    fetch(`/api/search?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Search is unavailable right now.');
        return payload as Payload;
      })
      .then(setData)
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Search is unavailable right now.'); });
    return () => controller.abort();
  }, [query, provider, page]);

  const goToPage = (nextPage: number) => {
    const next = new URL(parsed.href);
    next.searchParams.set('page', String(nextPage));
    onNavigate(next.href);
  };

  return <main className="h-full overflow-y-auto bg-ink px-5 py-8 sm:px-10 sm:py-12">
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center gap-3 border-b border-white/[0.08] pb-5">
        <SearchIcon className="h-5 w-5 shrink-0 text-verdigris-bright" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Web search</p>
          <h1 className="mt-1 truncate font-display text-3xl text-parchment">{query}</h1>
        </div>
        {data && <span className="text-xs text-ash">{data.results.length} results</span>}
      </div>

      {data && <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ash" aria-live="polite">
        {data.providers.map((item) => <span key={item.provider} className={item.ok ? 'text-verdigris-bright' : 'text-amber'}>
          {labels[item.provider]}: {item.ok ? `${item.count} results` : item.error || 'unavailable'}
        </span>)}
      </div>}
      {data?.providers.find((item) => item.suggestion)?.suggestion && <p className="mt-3 text-xs text-ash-light">Wikipedia suggested a spelling: <span className="text-parchment">{data.providers.find((item) => item.suggestion)?.suggestion}</span>. MiniTor searched it automatically.</p>}

      {!data && !error && <div className="mt-8 space-y-4" role="status" aria-label="Loading search results">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.025]" />)}
      </div>}

      {error && <section className="mt-8 rounded-xl border border-amber/20 bg-amber/[0.06] p-5 text-sm text-amber-glow" role="alert">
        <h2 className="font-medium">Search could not complete</h2><p className="mt-1 text-ash-light">{error}</p>
      </section>}

      {data && data.results.length === 0 && <section className="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.025] p-6" role="status">
        <h2 className="font-display text-2xl text-parchment">No results found</h2>
        <p className="mt-2 text-sm text-ash-light">Try a shorter query or check whether a provider is available.</p>
      </section>}

      {data && data.results.length > 0 && <ol className="mt-5 divide-y divide-white/[0.06]">
        {data.results.map((result, index) => <li key={`${result.url}-${index}`} className="py-5">
          <p className="text-xs text-verdigris-bright">{result.source}<span className="px-1.5 text-ash">·</span>{result.providers.map((id) => labels[id]).join(', ')}</p>
          <button type="button" onClick={() => onNavigate(result.url, { allowUnlisted: true })} className="mt-1 inline-block text-left font-body text-lg font-medium text-parchment decoration-verdigris-bright/70 underline-offset-4 hover:text-verdigris-glow hover:underline">
            {result.title}<span className="sr-only"> (opens in MiniTor)</span>
          </button>
          <p className="mt-1 break-all font-mono text-[11px] text-ash">{result.url}</p>
          {result.description && <p className="mt-2 max-w-3xl text-sm leading-6 text-ash-light">{result.description}</p>}
        </li>)}
      </ol>}

      {data && <div className="mt-5 flex items-center justify-between border-t border-white/[0.08] pt-4">
        <button type="button" disabled={page <= 1} onClick={() => goToPage(page - 1)} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
        <span className="text-xs text-ash">Page {page}</span>
        <button type="button" disabled={!data.hasMore} onClick={() => goToPage(page + 1)} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-40">Next <ArrowRightIcon className="ml-1 inline h-3.5 w-3.5" /></button>
      </div>}

      <p className="mt-8 text-[11px] leading-5 text-ash">Results are supplied by independent indexes. Search terms are sent to the listed providers; private mode only affects MiniTor&apos;s local history. <a className="text-verdigris-bright underline underline-offset-2" href="https://wiby.me/" target="_blank" rel="noopener noreferrer">Wiby</a> requires attribution when its results are shown.</p>
    </div>
  </main>;
}
