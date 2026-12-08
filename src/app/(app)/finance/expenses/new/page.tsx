import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { PageHeader } from "@/components/layout/page-header";
import { ExpenseForm } from "@/components/finance/money-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("expense"))("title") };
}

export default async function Page() {
  await requirePermission("finance.manage");
  const [t, tn, cats, cash, suppliers, groups] = await Promise.all([
    getTranslations("expense"), getTranslations("nav"),
    prisma.expenseCategory.findMany({ where: { deletedAt: null }, include: { account: true }, orderBy: { name: "asc" } }),
    prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } }),
    prisma.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.animalGroup.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { code: "asc" } }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("finance")} back="/finance" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <ExpenseForm
        categories={cats.filter((c) => c.key !== "livestock_purchases").map((c) => ({ id: c.id, key: c.key, name: c.name, nameAr: c.nameAr, capitalised: c.account.systemKey === "LIVESTOCK" }))}
        cashAccounts={cash.map((c) => ({ id: c.id, name: c.name }))} suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
        groups={groups.map((g) => ({ id: g.id, code: g.code, name: g.name }))}
      />
    </div>
  );
}
