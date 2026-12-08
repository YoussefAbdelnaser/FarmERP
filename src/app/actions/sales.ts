"use server";

import type { z } from "zod";
import { runService } from "./run";
import { recordSale, type SaleInputT } from "@/modules/sales/service";
import { recordPayment, type PaymentInput } from "@/modules/finance/payments";
import { billRent, saveLease, type BillRentInput, type LeaseInput } from "@/modules/sales/leases";

const PATHS = ["/sales", "/finance", "/purchasing", "/livestock", "/inventory", "/"];

export async function saleAction(input: SaleInputT) {
  return runService("sales.manage", async (tx, ctx) => (await recordSale(tx, ctx, input)).id, PATHS);
}
export async function paymentAction(input: z.input<typeof PaymentInput>) {
  return runService("finance.manage", async (tx, ctx) => (await recordPayment(tx, ctx, input)).number, PATHS);
}
export async function leaseAction(input: z.input<typeof LeaseInput>) {
  return runService("sales.manage", async (tx, ctx) => (await saveLease(tx, ctx, input)).id, PATHS);
}
export async function billRentAction(input: z.input<typeof BillRentInput>) {
  return runService("sales.manage", async (tx, ctx) => (await billRent(tx, ctx, input)).number, PATHS);
}
