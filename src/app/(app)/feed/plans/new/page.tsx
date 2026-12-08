import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ingredientOptions } from "@/modules/feed/queries";
import { groupsWithHeads } from "@/modules/feed/group-options";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { PlanEditor } from "@/components/feed/feed-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("plan"))("newTitle") };
}

export default async function Page() {
  await requirePermission("feed.manage");
  const [t, tn, groups, ingredients] = await Promise.all([getTranslations("plan"), getTranslations("nav"), groupsWithHeads(), ingredientOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("newTitle")} section={tn("feed")} back="/feed" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {groups.length && ingredients.length ? <PlanEditor groups={groups} ingredients={ingredients} /> : <Card><EmptyState>{t("needGroupsAndFeed")}</EmptyState></Card>}
    </div>
  );
}
