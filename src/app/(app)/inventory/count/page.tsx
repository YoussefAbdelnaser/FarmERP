import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { StockCountForm } from "@/components/inventory/stock-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("stock"))("countTitle") };
}

export default async function Page() {
  await requirePermission("inventory.adjust");
  const [t, tn, opts] = await Promise.all([getTranslations("stock"), getTranslations("nav"), formOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("countTitle")} section={tn("inventory")} back="/inventory" />
      <p className="text-sm text-muted-foreground">{t("countIntro")}</p>
      <StockCountForm opts={opts} />
    </div>
  );
}
