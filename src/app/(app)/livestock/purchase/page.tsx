import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { LivestockPurchaseForm } from "@/components/livestock/livestock-purchase-form";

export async function generateMetadata() {
  return { title: (await getTranslations("livestockPurchase"))("title") };
}

export default async function Page() {
  await requirePermission("purchasing.manage");
  const [t, tn, opts] = await Promise.all([getTranslations("livestockPurchase"), getTranslations("nav"), formOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("livestock")} back="/livestock" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <LivestockPurchaseForm opts={opts} />
    </div>
  );
}
