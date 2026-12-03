import { PrismaClient } from '@prisma/client';
import { prismaRuntimeDatabaseUrl } from './prisma-url';

/**
 * Single PrismaClient per process. Next dev's module reloading would otherwise
 * open a new connection pool on every edit until the database refuses more.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
const runtimeDatabaseUrl = prismaRuntimeDatabaseUrl(process.env.DATABASE_URL);

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(runtimeDatabaseUrl ? { datasources: { db: { url: runtimeDatabaseUrl } } } : {}),
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
