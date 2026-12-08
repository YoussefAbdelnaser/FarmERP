import type { Tx } from "./db";

/**
 * Gap-free, human-readable document numbers per prefix and year, e.g. PUR-2026-00012.
 * The counter row is locked by the UPDATE so two transactions can never get the same number.
 */
export async function nextNumber(tx: Tx, prefix: string, date: Date): Promise<string> {
  const year = date.getUTCFullYear();
  const key = `${prefix}-${year}`;
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "number_sequences" ("key", "nextValue") VALUES (${key}, 2)
    ON CONFLICT ("key") DO UPDATE SET "nextValue" = "number_sequences"."nextValue" + 1
    RETURNING "nextValue" - 1 AS value`;
  const value = Number(rows[0].value);
  return `${key}-${String(value).padStart(5, "0")}`;
}
