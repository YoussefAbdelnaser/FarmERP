import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { getPlan, ingredientOptions } from "@/modules/feed/queries";
import { groupsWithHeads } from "@/modules/feed/group-options";
import { formatDate } from "@/core/dates";
import { PageHeader } from "@/components/layout/page-header";
import { PlanEditor } from "@/components/feed/feed-forms";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("feed.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [t, tn, plan, groups, ingredients] = await Promise.all([getTranslations("plan"), getTranslations("nav"), getPlan(id), groupsWithHeads(), ingredientOptions()]);
  if (!plan) notFound();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={plan.name} section={tn("feed")} back="/feed" />
      <p className="text-sm text-muted-foreground">{t("editNote")}</p>
      <PlanEditor groups={groups} ingredients={ingredients} plan={{
        id: plan.id, groupId: plan.groupId, name: plan.name, notes: plan.notes ?? "",
        phases: plan.phases.map((p) => ({
          key: p.id, name: p.name, startDate: formatDate(p.startDate), endDate: p.endDate ? formatDate(p.endDate) : "", feedingsPerDay: String(p.feedingsPerDay),
          items: p.items.map((i) => ({ key: i.id, ingredientId: i.ingredientId, qty: i.qtyPerHeadPerDay.toString() })),
        })),
      }} />
    </div>
  );
}
