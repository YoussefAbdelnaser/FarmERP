import type { Tx } from "./db";

/**
 * Duplicate-submission guard. Every form posts a client-generated key; the first call
 * records it, a repeated call gets back the id of the document created the first time.
 */
export async function claimIdempotencyKey(
  tx: Tx,
  key: string | undefined,
  operation: string,
): Promise<{ duplicate: false } | { duplicate: true; resultId: string | null }> {
  if (!key) return { duplicate: false };
  const existing = await tx.idempotencyKey.findUnique({ where: { key } });
  if (existing) return { duplicate: true, resultId: existing.resultId };
  await tx.idempotencyKey.create({ data: { key, operation } });
  return { duplicate: false };
}

export async function completeIdempotencyKey(tx: Tx, key: string | undefined, resultId: string): Promise<void> {
  if (!key) return;
  await tx.idempotencyKey.update({ where: { key }, data: { resultId } });
}
