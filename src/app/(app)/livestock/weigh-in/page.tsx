import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { listAnimals } from "@/modules/livestock/queries";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { PageHeader } from "@/components/layout/page-header";
import { WeighInForm } from "@/components/livestock/weigh-in-form";

export async function generateMetadata() {
  return { title: (await getTranslations("weighIn"))("title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  await requirePermission("livestock.manage");
  const { group } = await searchParams;
  const [t, tn, animals, groups] = await Promise.all([
    getTranslations("weighIn"), getTranslations("nav"), listAnimals(),
    prisma.animalGroup.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { code: "asc" } }),
  ]);
  const today = todayCairo();
  const firstOfMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("livestock")} back="/livestock" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <WeighInForm
        defaultDate={formatDate(firstOfMonth)} defaultGroup={group}
        groups={groups.map((g) => ({ id: g.id, code: g.code, name: g.name }))}
        animals={animals.map((a) => ({
          id: a.id, tag: a.tag, groupId: a.groupId, groupCode: a.groupCode,
          lastWeight: a.currentWeight?.toString() ?? null, lastDate: a.lastWeighDate ? formatDate(a.lastWeighDate) : null,
          lastDateIso: a.lastWeighDate ? a.lastWeighDate.toISOString().slice(0, 10) : null,
        }))}
      />
    </div>
  );
}
