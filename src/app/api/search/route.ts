import type { NextRequest } from 'next/server';
import { failure, guard, ok, unauthorized } from '@/lib/api/respond';
import { getSessionUser } from '@/lib/auth/session';
import { searchWeb, type SearchProvider } from '@/lib/privacy/web-search';

export const dynamic = 'force-dynamic';

const allowed = new Set<SearchProvider>(['brave', 'marginalia', 'wiby', 'wikipedia']);

export async function GET(request: NextRequest) {
  return guard(async () => {
    const user = await getSessionUser();
    if (!user) return unauthorized();

    const query = request.nextUrl.searchParams.get('q') ?? '';
    const providerInput = request.nextUrl.searchParams.get('provider') ?? 'all';
    const pageInput = Number(request.nextUrl.searchParams.get('page') ?? '1');
    if (!query.trim()) return failure('Enter a search query.', 400);
    if (query.length > 1000) return failure('Search query is too long.', 400);
    if (providerInput !== 'all' && !allowed.has(providerInput as SearchProvider)) return failure('Unknown search provider.', 400);
    const page = Number.isInteger(pageInput) ? Math.max(1, Math.min(pageInput, 20)) : 1;
    const result = await searchWeb(query, providerInput as SearchProvider | 'all', page);
    const response = ok(result);
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    return response;
  });
}
