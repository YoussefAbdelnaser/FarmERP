import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { ReceiveStockForm } from "@/components/inventory/stock-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("stock"))("receiveTitle") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  await requirePermission("purchasing.manage");
  const { item } = await searchParams;
  const [t, tn, opts] = await Promise.all([getTranslations("stock"), getTranslations("nav"), formOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("receiveTitle")} section={tn("inventory")} back="/inventory" />
      <p className="text-sm text-muted-foreground">{t("receiveIntro")}</p>
      <ReceiveStockForm opts={opts} preselect={item} />
    </div>
  );
}
