import "server-only";
import { prisma } from "@/core/db";

/** Active groups with their current head count (for feed screens). */
export async function groupsWithHeads() {
  const groups = await prisma.animalGroup.findMany({
    where: { deletedAt: null, status: "ACTIVE" },
    include: { _count: { select: { animals: { where: { status: "ACTIVE", deletedAt: null } } } } },
    orderBy: { code: "asc" },
  });
  return groups.map((g) => ({ id: g.id, code: g.code, name: g.name, heads: g._count.animals }));
}
