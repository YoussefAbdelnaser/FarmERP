import { createClient, withTransaction, type Tx } from "@/core/db";
import { seedReferenceData } from "@/core/setup/reference-data";

export const testUrl = process.env.TEST_DATABASE_URL ?? "postgresql://farm:farm@localhost:5432/farm_erp_test?schema=public";
if (!testUrl.includes("_test")) throw new Error("Integration tests must run against a *_test database");
export const db = createClient(testUrl);

/** Empty every table in the TEST database, then load reference data. */
export async function resetDatabase() {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE ${list} CASCADE`);
  await db.$transaction(async (tx) => seedReferenceData(tx), { timeout: 60_000 });
}

export const inTx = <T>(fn: (tx: Tx) => Promise<T>) => withTransaction(fn, db);
export const day = (s: string) => new Date(`${s}T00:00:00Z`);
