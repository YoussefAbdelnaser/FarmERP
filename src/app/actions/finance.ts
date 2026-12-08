"use server";

import type { z } from "zod";
import { runService } from "./run";
import { recordExpense, recordMoneyMove, type ExpenseInput, type MoneyMoveInput } from "@/modules/finance/expenses";

const PATHS = ["/finance", "/purchasing", "/livestock", "/"];

export async function expenseAction(input: z.input<typeof ExpenseInput>) {
  return runService("finance.manage", async (tx, ctx) => (await recordExpense(tx, ctx, input)).number, PATHS);
}
export async function moneyMoveAction(input: z.input<typeof MoneyMoveInput>) {
  return runService("finance.manage", async (tx, ctx) => (await recordMoneyMove(tx, ctx, input)).number, PATHS);
}
