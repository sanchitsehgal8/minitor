import { describe, expect, it } from 'vitest';
import { prismaRuntimeDatabaseUrl } from '@/lib/db/prisma-url';

describe('Prisma runtime database URL', () => {
  it('disables prepared statements for Supabase transaction pooler connections', () => {
    const value = prismaRuntimeDatabaseUrl('postgresql://user:secret@aws-0-region.pooler.supabase.com:6543/postgres?sslmode=require');
    expect(new URL(value!).searchParams.get('pgbouncer')).toBe('true');
    expect(new URL(value!).searchParams.get('sslmode')).toBe('require');
  });

  it('forces transaction-pooler compatibility while preserving unrelated options', () => {
    const value = prismaRuntimeDatabaseUrl('postgresql://user:secret@aws-0-region.pooler.supabase.com:6543/postgres?pgbouncer=false&connection_limit=1');
    expect(new URL(value!).searchParams.get('pgbouncer')).toBe('true');
    expect(new URL(value!).searchParams.get('connection_limit')).toBe('1');
  });

  it('does not change direct, session-pooler, or local SQLite URLs', () => {
    const urls = [
      'postgresql://user:secret@db.project.supabase.co:5432/postgres',
      'postgresql://user:secret@aws-0-region.pooler.supabase.com:5432/postgres',
      'file:./dev.db',
    ];
    for (const value of urls) expect(prismaRuntimeDatabaseUrl(value)).toBe(value);
  });
});
