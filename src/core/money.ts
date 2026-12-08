import Decimal from "decimal.js";

/**
 * Exact decimal arithmetic for money, quantities and costs.
 * Never use JavaScript numbers for financial values.
 */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type DecimalInput = Decimal.Value | { toString(): string };

export const ZERO = new Decimal(0);

/** Convert anything decimal-like (string, number, Prisma.Decimal, decimal.js) to decimal.js. */
export function d(value: DecimalInput | null | undefined): Decimal {
  if (value === null || value === undefined) return new Decimal(0);
  if (Decimal.isDecimal(value)) return value as Decimal;
  if (typeof value === "string" || typeof value === "number") return new Decimal(value);
  return new Decimal(value.toString());
}

/** EGP amounts: 2 decimal places. */
export const roundMoney = (v: DecimalInput) => d(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
/** Unit costs and prices: 4 decimal places. */
export const roundCost = (v: DecimalInput) => d(v).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
/** Quantities and weights: 3 decimal places (grams for kg). */
export const roundQty = (v: DecimalInput) => d(v).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);

export function sum(values: DecimalInput[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(d(v)), new Decimal(0));
}

/** Safe division: returns null when the divisor is zero. */
export function div(a: DecimalInput, b: DecimalInput): Decimal | null {
  const divisor = d(b);
  if (divisor.isZero()) return null;
  return d(a).div(divisor);
}

/** String form for writing to Prisma Decimal columns. */
export const money = (v: DecimalInput) => roundMoney(v).toFixed(2);
export const cost = (v: DecimalInput) => roundCost(v).toFixed(4);
export const qty = (v: DecimalInput) => roundQty(v).toFixed(3);
