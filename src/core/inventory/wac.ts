import { d, roundCost, roundMoney, roundQty, type Decimal, type DecimalInput } from "../money";

/**
 * Weighted average cost (WAC) — pure functions, no database.
 *
 * State per item and location: quantity, total value, average unit cost.
 *  - Receipt: value += qty × unitCost; qty += qty; avg = value / qty.
 *  - Issue: cost = qty × avg (rounded to 0.01); value -= cost; avg unchanged.
 *    Issuing the entire remaining quantity takes the entire remaining value, so no
 *    rounding residue is ever left behind on an empty item.
 *  - Stock below zero only happens through an authorised override. A receipt into negative
 *    stock is valued at the receipt cost; the difference is returned as `revaluation`
 *    so the caller can post it to the inventory adjustment account.
 */
export interface StockState {
  quantity: Decimal;
  value: Decimal;
  avgCost: Decimal;
}

export const emptyState = (): StockState => ({ quantity: d(0), value: d(0), avgCost: d(0) });

export function stateFrom(quantity: DecimalInput, value: DecimalInput, avgCost: DecimalInput): StockState {
  return { quantity: d(quantity), value: d(value), avgCost: d(avgCost) };
}

export interface ReceiptResult {
  state: StockState;
  /** Total cost of the receipt (qty × unit cost, rounded). */
  receiptValue: Decimal;
  /** Value correction needed when receiving into negative stock (debit inventory if positive). */
  revaluation: Decimal;
}

export function applyReceipt(s: StockState, quantity: DecimalInput, unitCost: DecimalInput): ReceiptResult {
  const q = roundQty(quantity);
  if (q.lte(0)) throw new Error("Receipt quantity must be positive");
  const uc = d(unitCost);
  if (uc.isNegative()) throw new Error("Unit cost cannot be negative");
  const receiptValue = roundMoney(q.times(uc));
  const newQty = s.quantity.plus(q);

  if (s.quantity.lt(0)) {
    // Receiving into negative stock: value the resulting position at the receipt cost.
    const newValue = roundMoney(newQty.times(uc));
    const revaluation = newValue.minus(s.value.plus(receiptValue));
    return {
      state: { quantity: newQty, value: newValue, avgCost: roundCost(uc) },
      receiptValue,
      revaluation,
    };
  }

  const newValue = s.value.plus(receiptValue);
  const avg = newQty.isZero() ? d(0) : roundCost(newValue.div(newQty));
  return { state: { quantity: newQty, value: newValue, avgCost: avg }, receiptValue, revaluation: d(0) };
}

export interface IssueResult {
  state: StockState;
  unitCost: Decimal;
  /** Positive cost of the goods issued. */
  totalCost: Decimal;
  wentNegative: boolean;
}

/**
 * Issue (consume) stock at the current average cost.
 * `fallbackUnitCost` is used only when there is no average yet (issuing from zero under override).
 */
export function applyIssue(s: StockState, quantity: DecimalInput, fallbackUnitCost: DecimalInput = 0): IssueResult {
  const q = roundQty(quantity);
  if (q.lte(0)) throw new Error("Issue quantity must be positive");
  const newQty = s.quantity.minus(q);
  const unitCost = s.avgCost.gt(0) ? s.avgCost : roundCost(fallbackUnitCost);

  let totalCost: Decimal;
  if (newQty.isZero()) totalCost = s.value; // take exactly what is left
  else totalCost = roundMoney(q.times(unitCost));

  const newValue = s.value.minus(totalCost);
  return {
    state: { quantity: newQty, value: newQty.isZero() ? d(0) : newValue, avgCost: newQty.isZero() ? d(0) : unitCost },
    unitCost,
    totalCost,
    wentNegative: newQty.lt(0),
  };
}

/** Days until a stock runs out at a daily consumption rate; null when nothing is consumed. */
export function daysOfStockRemaining(quantity: DecimalInput, dailyUse: DecimalInput): Decimal | null {
  const use = d(dailyUse);
  if (use.lte(0)) return null;
  const q = d(quantity);
  return q.lte(0) ? d(0) : q.div(use).toDecimalPlaces(1);
}
