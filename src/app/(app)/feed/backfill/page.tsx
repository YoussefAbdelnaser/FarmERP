import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { groupsWithHeads } from "@/modules/feed/group-options";
import { PageHeader } from "@/components/layout/page-header";
import { BackfillForm } from "@/components/feed/feed-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("backfill"))("title") };
}

export default async function Page() {
  await requirePermission("feed.manage");
  const [t, tn, groups] = await Promise.all([getTranslations("backfill"), getTranslations("nav"), groupsWithHeads()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("feed")} back="/feed" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <BackfillForm groups={groups} />
    </div>
  );
}
