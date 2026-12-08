import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { listAnimals } from "@/modules/livestock/queries";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { PageHeader } from "@/components/layout/page-header";
import { TransferForm } from "@/components/livestock/transfer-form";

export async function generateMetadata() {
  return { title: (await getTranslations("transfer"))("title") };
}

export default async function Page() {
  await requirePermission("livestock.manage");
  const [t, tn, animals, groups] = await Promise.all([
    getTranslations("transfer"), getTranslations("nav"), listAnimals(),
    prisma.animalGroup.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { code: "asc" } }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("livestock")} back="/livestock" />
      <TransferForm
        defaultDate={formatDate(todayCairo())}
        groups={groups.map((g) => ({ id: g.id, code: g.code, name: g.name, speciesId: g.speciesId }))}
        animals={animals.map((a) => ({ id: a.id, tag: a.tag, groupId: a.groupId, speciesId: a.speciesId, currentWeight: a.currentWeight?.toString() ?? null }))}
      />
    </div>
  );
}
