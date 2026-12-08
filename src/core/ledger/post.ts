import type { Tx } from "../db";
import type { SourceType, VerificationStatus } from "@/generated/prisma/enums";
import { DomainError, PeriodClosedError } from "../errors";
import { nextNumber } from "../sequence";
import { formatDate } from "../dates";
import { normaliseLines, type DraftLine } from "./validate";

export interface PostEntryInput {
  date: Date;
  description: string;
  sourceType: SourceType;
  sourceId?: string | null;
  lines: DraftLine[];
  userId?: string | null;
  verification?: VerificationStatus;
}

/** Resolve systemKey -> account id once per transaction. */
async function resolveAccounts(tx: Tx, lines: DraftLine[]): Promise<Map<string, string>> {
  const keys = [...new Set(lines.map((l) => l.accountKey).filter((k): k is string => !!k))];
  const ids = [...new Set(lines.map((l) => l.accountId).filter((k): k is string => !!k))];
  const accounts = await tx.account.findMany({
    where: { OR: [{ systemKey: { in: keys } }, { id: { in: ids } }] },
    select: { id: true, systemKey: true, isPostable: true, isActive: true, code: true },
  });
  const map = new Map<string, string>();
  for (const a of accounts) {
    if (!a.isPostable || !a.isActive) {
      throw new DomainError("ACCOUNT_NOT_POSTABLE", `Account ${a.code} cannot receive postings`);
    }
    map.set(a.id, a.id);
    if (a.systemKey) map.set(a.systemKey, a.id);
  }
  for (const k of [...keys, ...ids]) {
    if (!map.has(k)) throw new DomainError("ACCOUNT_NOT_FOUND", `Account ${k} does not exist`);
  }
  return map;
}

export async function assertPeriodOpen(tx: Tx, date: Date): Promise<void> {
  const period = await tx.fiscalPeriod.findUnique({
    where: { year_month: { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 } },
    select: { closedAt: true },
  });
  if (period?.closedAt) throw new PeriodClosedError(formatDate(date));
}

/**
 * The only way money moves in the system. Validates, numbers and writes a balanced
 * journal entry inside the caller's transaction. The database re-checks the balance at commit.
 */
export async function postJournalEntry(tx: Tx, input: PostEntryInput) {
  const lines = normaliseLines(input.lines);
  await assertPeriodOpen(tx, input.date);
  const accounts = await resolveAccounts(tx, lines);
  const number = await nextNumber(tx, "JE", input.date);
  return tx.journalEntry.create({
    data: {
      number,
      entryDate: input.date,
      description: input.description,
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      verification: input.verification ?? "VERIFIED",
      createdById: input.userId ?? null,
      lines: {
        create: lines.map((l) => ({
          accountId: accounts.get(l.accountId ?? l.accountKey!)!,
          debit: l.debit,
          credit: l.credit,
          costCenterId: l.costCenterId ?? null,
          supplierId: l.supplierId ?? null,
          customerId: l.customerId ?? null,
          employeeId: l.employeeId ?? null,
          memo: l.memo ?? null,
        })),
      },
    },
    include: { lines: true },
  });
}

/**
 * Cancel a posted entry by posting its mirror image (debits and credits swapped)
 * and marking the original REVERSED. Nothing is deleted.
 */
export async function reverseJournalEntry(
  tx: Tx,
  entryId: string,
  opts: { date: Date; reason: string; userId?: string | null },
) {
  const original = await tx.journalEntry.findUnique({ where: { id: entryId }, include: { lines: true } });
  if (!original) throw new DomainError("NOT_FOUND", "Journal entry not found");
  if (original.status !== "POSTED") throw new DomainError("ALREADY_REVERSED", `Entry ${original.number} is already reversed`);
  await assertPeriodOpen(tx, opts.date);
  const number = await nextNumber(tx, "JE", opts.date);
  const reversal = await tx.journalEntry.create({
    data: {
      number,
      entryDate: opts.date,
      description: `Reversal of ${original.number}: ${opts.reason}`,
      sourceType: "REVERSAL",
      sourceId: original.id,
      reversalOfId: original.id,
      createdById: opts.userId ?? null,
      lines: {
        create: original.lines.map((l) => ({
          accountId: l.accountId,
          debit: l.credit,
          credit: l.debit,
          costCenterId: l.costCenterId,
          supplierId: l.supplierId,
          customerId: l.customerId,
          employeeId: l.employeeId,
          memo: l.memo,
        })),
      },
    },
  });
  await tx.journalEntry.update({ where: { id: original.id }, data: { status: "REVERSED" } });
  return reversal;
}
