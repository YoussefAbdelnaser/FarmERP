import { getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { ingredientOptions } from "@/modules/feed/queries";
import { groupsWithHeads } from "@/modules/feed/group-options";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { DailyFeedingForm } from "@/components/feed/feed-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("daily"))("title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const user = await requirePermission("feed.manage");
  const { group } = await searchParams;
  const [t, tn, groups, ingredients] = await Promise.all([getTranslations("daily"), getTranslations("nav"), groupsWithHeads(), ingredientOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("feed")} back="/feed" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {groups.length ? <DailyFeedingForm groups={groups} ingredients={ingredients} defaultGroup={group} canOverride={can(user, "stock.override_negative")} /> : <Card><EmptyState>{t("noGroups")}</EmptyState></Card>}
    </div>
  );
}
