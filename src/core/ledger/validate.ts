import { d, roundMoney, sum, type DecimalInput } from "../money";
import { DomainError, UnbalancedEntryError } from "../errors";

export interface DraftLine {
  /** Either accountId or accountKey (systemKey) must be given. */
  accountId?: string;
  accountKey?: string;
  debit?: DecimalInput;
  credit?: DecimalInput;
  costCenterId?: string | null;
  supplierId?: string | null;
  customerId?: string | null;
  employeeId?: string | null;
  memo?: string | null;
}

export interface NormalisedLine extends Omit<DraftLine, "debit" | "credit"> {
  debit: string;
  credit: string;
}

/**
 * Pure validation of a journal entry's lines: rounds to 2 decimals, drops zero lines,
 * rejects negative or two-sided lines, and checks debits equal credits.
 */
export function normaliseLines(lines: DraftLine[]): NormalisedLine[] {
  const out: NormalisedLine[] = [];
  for (const [i, line] of lines.entries()) {
    if (!line.accountId && !line.accountKey) {
      throw new DomainError("INVALID_LINE", `Line ${i + 1} has no account`);
    }
    const debit = roundMoney(line.debit ?? 0);
    const credit = roundMoney(line.credit ?? 0);
    if (debit.isNegative() || credit.isNegative()) {
      throw new DomainError("INVALID_LINE", `Line ${i + 1} has a negative amount`);
    }
    if (debit.gt(0) && credit.gt(0)) {
      throw new DomainError("INVALID_LINE", `Line ${i + 1} has both a debit and a credit`);
    }
    if (debit.isZero() && credit.isZero()) continue;
    out.push({ ...line, debit: debit.toFixed(2), credit: credit.toFixed(2) });
  }
  const totalDebit = sum(out.map((l) => l.debit));
  const totalCredit = sum(out.map((l) => l.credit));
  if (!totalDebit.eq(totalCredit)) throw new UnbalancedEntryError(totalDebit.toFixed(2), totalCredit.toFixed(2));
  if (out.length < 2) throw new DomainError("EMPTY_ENTRY", "A journal entry needs at least two non-zero lines");
  return out;
}

/**
 * Split an amount across weights so the parts add up exactly to the total
 * (largest-remainder rounding). Used for landed costs and cost allocation.
 */
export function allocate(total: DecimalInput, weights: DecimalInput[], decimals = 2): string[] {
  const t = d(total);
  const w = weights.map((x) => d(x));
  const wSum = sum(w);
  if (w.length === 0) return [];
  if (wSum.isZero()) throw new DomainError("ALLOCATION_ZERO_WEIGHTS", "Cannot allocate across zero weights");
  const factor = d(10).pow(decimals);
  const units = t.times(factor).toDecimalPlaces(0);
  const raw = w.map((x) => units.times(x).div(wSum));
  const floored = raw.map((x) => x.floor());
  let remainder = units.minus(sum(floored)).toNumber();
  const order = raw
    .map((x, i) => ({ i, frac: x.minus(x.floor()) }))
    .sort((a, b) => b.frac.comparedTo(a.frac) || a.i - b.i);
  const result = [...floored];
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    result[order[k].i] = result[order[k].i].plus(1);
  }
  return result.map((x) => x.div(factor).toFixed(decimals));
}
