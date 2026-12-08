import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate } from "@/core/dates";
import { moneyAccounts, openPurchases, openSales, partyBalances } from "@/modules/finance/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { PaymentForm } from "@/components/finance/payment-form";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ direction?: string }> }) {
  const t = await getTranslations("payment");
  return { title: t((await searchParams).direction === "IN" ? "titleIn" : "titleOut") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ direction?: string; party?: string }> }) {
  await requirePermission("finance.manage");
  const sp = await searchParams;
  const IN = sp.direction === "IN";
  const [t, tn, accounts, balances] = await Promise.all([getTranslations("payment"), getTranslations("nav"), moneyAccounts(), partyBalances(IN ? "customer" : "supplier")]);
  const parties = IN
    ? await prisma.customer.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } })
    : await prisma.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });
  const docs = IN ? await openSales() : await openPurchases();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t(IN ? "titleIn" : "titleOut")} section={tn("finance")} back="/finance" />
      <p className="text-sm text-muted-foreground">{t(IN ? "introIn" : "introOut")}</p>
      {parties.length ? (
        <PaymentForm opts={{
          direction: IN ? "IN" : "OUT", partyId: sp.party,
          parties: parties.map((p) => ({ id: p.id, name: p.name, balance: (balances.get(p.id) ?? 0).toString() })),
          cashAccounts: accounts.map((a) => ({ id: a.id, name: a.name, balance: a.balance.toString() })),
          docs: docs.map((x) => ({ id: x.id, number: x.number, date: formatDate(x.date), total: x.total.toString(), open: x.open.toString(), partyId: x.partyId })),
        }} />
      ) : <Card><EmptyState>{t(IN ? "noCustomers" : "noSuppliers")}</EmptyState></Card>}
    </div>
  );
}
