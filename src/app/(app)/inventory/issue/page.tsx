import { getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { IssueStockForm } from "@/components/inventory/stock-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("stock"))("issueTitle") };
}

export default async function Page() {
  const user = await requirePermission("inventory.manage");
  const [t, tn, opts] = await Promise.all([getTranslations("stock"), getTranslations("nav"), formOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("issueTitle")} section={tn("inventory")} back="/inventory" />
      <p className="text-sm text-muted-foreground">{t("issueIntro")}</p>
      <IssueStockForm opts={opts} canOverride={can(user, "stock.override_negative")} />
    </div>
  );
}
