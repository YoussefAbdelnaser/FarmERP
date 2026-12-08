import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { ItemForm } from "@/components/inventory/item-form";

export async function generateMetadata() {
  return { title: (await getTranslations("item"))("newTitle") };
}

export default async function Page() {
  await requirePermission("inventory.manage");
  const [t, tn, opts] = await Promise.all([getTranslations("item"), getTranslations("nav"), formOptions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("newTitle")} section={tn("inventory")} back="/inventory" />
      <Card className="p-4"><ItemForm opts={opts} /></Card>
    </div>
  );
}
