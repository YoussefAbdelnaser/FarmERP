"use server";

import type { z } from "zod";
import { runService, plain } from "./run";
import { requirePermission } from "@/core/auth/session";
import { withTransaction } from "@/core/db";
import { parseDate } from "@/core/dates";
import {
  backfillFeedingByPlan, plannedFeeding, postFeedingRun, savePlan,
  type BackfillInput, type FeedingRunInput, type PlanInput,
} from "@/modules/feed/service";

const PATHS = ["/feed", "/inventory", "/livestock", "/"];

export async function savePlanAction(input: z.input<typeof PlanInput>, id?: string) {
  return runService("feed.manage", async (tx, ctx) => (await savePlan(tx, ctx, input, id)).id, PATHS);
}
export async function feedingRunAction(input: z.input<typeof FeedingRunInput>) {
  return runService("feed.manage", async (tx, ctx) => { await postFeedingRun(tx, ctx, input); }, PATHS);
}
export async function backfillAction(input: z.input<typeof BackfillInput>) {
  return runService("feed.manage", (tx, ctx) => backfillFeedingByPlan(tx, ctx, input), PATHS);
}

/** Planned quantities for a group on a date (for the daily feeding screen). */
export async function plannedFeedingAction(groupId: string, date: string) {
  await requirePermission("feed.view");
  const day = parseDate(date);
  if (!day) return null;
  const p = await withTransaction((tx) => plannedFeeding(tx, groupId, day));
  return plain({
    headCount: p.headCount, phase: p.phase,
    lines: p.lines.map((l) => ({ ingredientId: l.ingredientId, name: l.name, nameAr: l.nameAr, perHead: l.perHead.toString(), plannedQty: l.plannedQty.toFixed(3), stock: l.stock.toFixed(3), avgCost: l.avgCost.toFixed(4) })),
  });
}
