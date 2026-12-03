/**
 * Supabase's shared transaction pooler (port 6543) needs Prisma's PgBouncer
 * compatibility mode. Add the flag in the runtime client even if a hosted
 * environment variable was copied without it; keep schema-tool URLs separate.
 */
export function prismaRuntimeDatabaseUrl(databaseUrl: string | undefined): string | undefined {
  if (!databaseUrl) return undefined;
  try {
    const url = new URL(databaseUrl);
    const isSupabaseTransactionPooler =
      url.hostname.toLowerCase().endsWith('.pooler.supabase.com') && url.port === '6543';
    if (!isSupabaseTransactionPooler || url.searchParams.get('pgbouncer') === 'true') return databaseUrl;
    url.searchParams.set('pgbouncer', 'true');
    return url.toString();
  } catch {
    // Let Prisma report malformed or non-URL datasource values as before.
    return databaseUrl;
  }
}
