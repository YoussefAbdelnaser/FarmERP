import type { Tx } from "@/core/db";

/** The cost centre that collects every cost of a livestock group (created with the group). */
export async function groupCostCenterId(tx: Tx, groupId: string): Promise<string> {
  const existing = await tx.costCenter.findUnique({ where: { groupId }, select: { id: true } });
  if (existing) return existing.id;
  const group = await tx.animalGroup.findUniqueOrThrow({ where: { id: groupId }, select: { code: true, name: true } });
  const cc = await tx.costCenter.create({
    data: { kind: "ANIMAL_GROUP", code: `GRP-${group.code}`, name: group.name, groupId },
  });
  return cc.id;
}
