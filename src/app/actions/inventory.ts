"use server";

import type { z } from "zod";
import { runService } from "./run";
import {
  deleteItem, issueStock, recordOpeningStock, recordStockCount, saveItem,
  type IssueInput, type ItemInput, type OpeningStockInput, type StockCountInput,
} from "@/modules/inventory/service";

const PATHS = ["/inventory", "/feed", "/", "/finance"];

export async function saveItemAction(input: z.input<typeof ItemInput>, id?: string) {
  return runService("inventory.manage", async (tx, ctx) => (await saveItem(tx, ctx, input, id)).id, PATHS);
}
export async function deleteItemAction(id: string) {
  return runService("inventory.manage", async (tx, ctx) => { await deleteItem(tx, ctx, id); }, PATHS);
}
export async function openingStockAction(input: z.input<typeof OpeningStockInput>) {
  return runService("inventory.manage", async (tx, ctx) => { await recordOpeningStock(tx, ctx, input); }, PATHS);
}
export async function stockCountAction(input: z.input<typeof StockCountInput>) {
  return runService("inventory.adjust", async (tx, ctx) => (await recordStockCount(tx, ctx, input)).changed, PATHS);
}
export async function issueStockAction(input: z.input<typeof IssueInput>) {
  return runService("inventory.manage", async (tx, ctx) => { await issueStock(tx, ctx, input); }, [...PATHS, "/livestock"]);
}
