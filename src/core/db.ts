import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, Prisma } from "@/generated/prisma/client";

export type Tx = Prisma.TransactionClient;

function createClient(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** The app's shared client, created on first use (so tests can import modules without a DATABASE_URL). */
function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) globalForPrisma.prisma = createClient();
  return globalForPrisma.prisma;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get: (_t, prop) => {
    const client = getPrisma();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export { createClient };

/**
 * Run a business workflow atomically. Uses SERIALIZABLE isolation and retries on
 * serialization conflicts, so concurrent stock or balance updates cannot interleave.
 */
export async function withTransaction<T>(
  fn: (tx: Tx) => Promise<T>,
  client: PrismaClient = getPrisma(),
  maxRetries = 3,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await client.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        timeout: 20_000,
        maxWait: 10_000,
      });
    } catch (err) {
      const code = (err as { code?: string }).code;
      const retryable = code === "P2034" || String((err as Error).message).includes("could not serialize");
      if (!retryable || attempt >= maxRetries) throw err;
    }
  }
}
