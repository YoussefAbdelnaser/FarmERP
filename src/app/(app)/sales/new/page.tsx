import { getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { listAnimals } from "@/modules/livestock/queries";
import { formOptions } from "@/modules/inventory/queries";
import { PageHeader } from "@/components/layout/page-header";
import { SaleForm } from "@/components/sales/sale-form";

export async function generateMetadata() {
  return { title: (await getTranslations("sale"))("title") };
}

export default async function Page() {
  const user = await requirePermission("sales.manage");
  const [t, tn, customers, animals, opts] = await Promise.all([
    getTranslations("sale"), getTranslations("nav"), prisma.customer.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), listAnimals(), formOptions(),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("sales")} back="/sales" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <SaleForm showCost={can(user, "finance.view_amounts")} opts={{
        customers: customers.map((c) => ({ id: c.id, name: c.name })),
        cashAccounts: opts.cashAccounts.map((c) => ({ id: c.id, name: c.name })),
        groups: opts.groups.map((g) => ({ id: g.id, code: g.code, name: g.name })),
        animals: animals.map((a) => ({ id: a.id, tag: a.tag, groupId: a.groupId, groupCode: a.groupCode, weight: a.currentWeight?.toString() ?? null, cost: a.totalCost.toFixed(2), verified: a.verification === "VERIFIED" })),
        items: opts.items.filter((i) => Number(i.stock) > 0).map((i) => ({ id: i.id, name: i.name, nameAr: i.nameAr, unit: i.unit, stock: i.stock, avgCost: i.avgCost })),
      }} />
    </div>
  );
}
