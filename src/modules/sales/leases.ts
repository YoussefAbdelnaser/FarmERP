import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, money } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { feddanQiratToM2 } from "@/core/units";
import { todayCairo } from "@/core/dates";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";
import { recordSale, resolveCustomer } from "./service";

/**
 * Land the farm rents OUT (the 110 feddans until 2028). The lease records the tenant, area, term and rent;
 * each rent period is billed as a sale line of kind LAND_RENT (revenue: land rent income) so it shows on the
 * tenant's balance, and the payment is then received like any other customer receipt.
 */
export const LeaseInput = z.object({
  tenantId: zId.optional(),
  newTenantName: z.string().trim().min(1).max(120).optional(),
  feddans: zDecimal({ dp: 3, positive: true }),
  startDate: zDate,
  endDate: zDate,
  rentAmount: zDecimal({ dp: 2, positive: true }),
  frequency: z.enum(["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL"]),
  notes: zOptText(1000),
}).refine((v) => v.tenantId || v.newTenantName, { message: "tenant_required", path: ["tenantId"] });

export async function saveLease(tx: Tx, ctx: ServiceContext, raw: z.input<typeof LeaseInput>) {
  const l = LeaseInput.parse(raw);
  if (l.endDate <= l.startDate) throw new DomainError("DATE_RANGE", "The lease must end after it starts");
  const tenantId = await resolveCustomer(tx, l.tenantId, l.newTenantName);
  const code = await nextNumber(tx, "LSE", l.startDate);
  const lease = await tx.landLease.create({ data: {
    code, tenantId, areaM2: money(feddanQiratToM2(d(l.feddans).toNumber(), 0)), startDate: l.startDate, endDate: l.endDate,
    rentAmount: l.rentAmount, frequency: l.frequency, notes: l.notes ?? null,
  } });
  await writeAudit(tx, { userId: ctx.userId, action: "create", entityType: "LandLease", entityId: lease.id, after: { code, rent: l.rentAmount, frequency: l.frequency } });
  return lease;
}

export const BillRentInput = z.object({
  leaseId: zId,
  date: zDate,
  periodLabel: z.string().trim().min(2).max(80),
  amount: zDecimal({ dp: 2, positive: true }).optional(),
  receipt: z.object({ cashAccountId: zId, amount: zDecimal({ dp: 2, positive: true }), reference: zOptText(60) }).optional(),
});

/** Bill one rent period to the tenant (and optionally record the money received now). */
export async function billRent(tx: Tx, ctx: ServiceContext, raw: z.input<typeof BillRentInput>) {
  const b = BillRentInput.parse(raw);
  const lease = await tx.landLease.findUnique({ where: { id: b.leaseId } });
  if (!lease) throw new DomainError("LEASE_NOT_FOUND", "Lease not found");
  if (b.date > todayCairo()) throw new DomainError("FUTURE_DATE", "The date is in the future");
  return recordSale(tx, ctx, {
    customerId: lease.tenantId, saleDate: b.date, notes: `Lease ${lease.code}`,
    receipt: b.receipt,
    lines: [{ kind: "LAND_RENT", description: `Land rent ${lease.code} · ${b.periodLabel}`, quantity: "1", unitPrice: b.amount ?? lease.rentAmount.toString() }],
  });
}
