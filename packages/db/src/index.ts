import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export * from "./generated/prisma/client";

// ---- Read cache -------------------------------------------------------------
// Every read is cached in memory by (model, operation, args). Any write through
// this client clears the whole cache, so pages never show data older than the
// last write made by this server. Writes made elsewhere (another process on the
// same database) show up after at most CACHE_TTL_MS.
// ponytail: in-process, whole-cache invalidation, single server instance only.
// Use Redis + per-table tags if this ever runs as more than one instance.
const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 1000;
const READS = new Set(["findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow", "findMany", "count", "aggregate", "groupBy"]);

const cache = new Map<string, { at: number; value: unknown }>();
let generation = 0; // bumped on every write; stops in-flight reads from caching pre-write data

export function clearQueryCache() {
  generation++;
  cache.clear();
}

function cacheKey(model: string, operation: string, args: unknown) {
  try {
    // Dates count to the minute, so "due before now"-style queries can hit the cache
    // (the result may lag "now" by under a minute, same as the TTL).
    return `${model}.${operation}:${JSON.stringify(args, function (k, v) {
      const raw = (this as Record<string, unknown>)[k];
      return raw instanceof Date ? `D${Math.floor(raw.getTime() / 60_000)}` : v;
    })}`;
  } catch {
    return null; // e.g. BigInt in args: just don't cache
  }
}

function createClient() {
  const base = new PrismaClient({
    // Keep idle connections open: a fresh TLS connection to Neon costs several round trips.
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, idleTimeoutMillis: 300_000 }),
  });
  return base.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        if (!model || !READS.has(operation)) {
          clearQueryCache(); // writes and raw queries
          return query(args);
        }
        const key = cacheKey(model, operation, args);
        if (!key) return query(args);
        const hit = cache.get(key);
        if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
        const gen = generation;
        const value = await query(args);
        if (gen === generation) {
          if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
          cache.set(key, { at: Date.now(), value });
        }
        return value;
      },
    },
  });
}

// Reuse one client across hot reloads in dev.
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
