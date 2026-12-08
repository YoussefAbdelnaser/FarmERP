"use server";

import type { z } from "zod";
import { runService } from "./run";
import { recordPurchase, verifyPurchase, type PurchaseInputT } from "@/modules/purchasing/service";
import {
  recordWeighIn, saveGroup, setMarketPrice, transferAnimals, updateAnimal, saveBreed,
  type GroupInput, type WeighInInput, type TransferInput, type MarketPriceInput, type AnimalUpdateInput,
} from "@/modules/livestock/service";

const PATHS = ["/livestock", "/", "/feed", "/purchasing", "/finance"];

export async function purchaseAction(input: PurchaseInputT) {
  return runService("purchasing.manage", async (tx, ctx) => (await recordPurchase(tx, ctx, input)).id, [...PATHS, "/inventory"]);
}
export async function verifyPurchaseAction(id: string) {
  return runService("data.verify", async (tx, ctx) => { await verifyPurchase(tx, ctx, id); }, [...PATHS, "/inventory"]);
}
export async function weighInAction(input: z.input<typeof WeighInInput>) {
  return runService("livestock.manage", async (tx, ctx) => (await recordWeighIn(tx, ctx, input)).saved, PATHS);
}
export async function transferAction(input: z.input<typeof TransferInput>) {
  return runService("livestock.manage", async (tx, ctx) => { await transferAnimals(tx, ctx, input); }, PATHS);
}
export async function saveGroupAction(input: z.input<typeof GroupInput>, id?: string) {
  return runService("livestock.manage", async (tx, ctx) => (await saveGroup(tx, ctx, input, id)).id, PATHS);
}
export async function marketPriceAction(input: z.input<typeof MarketPriceInput>) {
  return runService("livestock.manage", async (tx, ctx) => { await setMarketPrice(tx, ctx, input); }, PATHS);
}
export async function updateAnimalAction(id: string, input: z.input<typeof AnimalUpdateInput>) {
  return runService("livestock.manage", async (tx, ctx) => { await updateAnimal(tx, ctx, id, input); }, PATHS);
}
export async function addBreedAction(speciesId: string, name: string) {
  return runService("livestock.manage", async (tx) => (await saveBreed(tx, speciesId, name)).id, PATHS);
}
