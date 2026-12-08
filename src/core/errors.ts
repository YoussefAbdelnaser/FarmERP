/** Business-rule violation that should be shown to the user (not a bug). */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export class NegativeStockError extends DomainError {
  constructor(details: { itemId: string; locationId: string; available: string; requested: string }) {
    super("NEGATIVE_STOCK", "Not enough stock for this transaction", details);
  }
}

export class UnbalancedEntryError extends DomainError {
  constructor(debit: string, credit: string) {
    super("UNBALANCED_ENTRY", `Journal entry is not balanced (debit ${debit}, credit ${credit})`, { debit, credit });
  }
}

export class PeriodClosedError extends DomainError {
  constructor(date: string) {
    super("PERIOD_CLOSED", `The accounting period for ${date} is closed`, { date });
  }
}

export class PermissionError extends DomainError {
  constructor(permission: string) {
    super("FORBIDDEN", `You do not have permission: ${permission}`, { permission });
  }
}
