import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { formOptions, getItem } from "@/modules/inventory/queries";
import { prisma } from "@/core/db";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { ItemForm } from "@/components/inventory/item-form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("inventory.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [t, found, opts, moves] = await Promise.all([getTranslations("item"), getItem(id), formOptions(), prisma.inventoryTransactionLine.count({ where: { itemId: id } })]);
  if (!found) notFound();
  const { item } = found;
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("editTitle")} section={item.name} back={`/inventory/${id}`} />
      <Card className="p-4">
        <ItemForm opts={opts} unitLocked={moves > 0} item={{
          id, sku: item.sku, name: item.name, categoryId: item.categoryId, unit: item.unit, minStock: s(item.minStock), price: s(item.lastPurchasePrice), description: s(item.description),
        }} />
      </Card>
    </div>
  );
}
