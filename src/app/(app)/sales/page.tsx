import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { HandCoins, Landmark, Plus } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate } from "@/core/dates";
import { d } from "@/core/money";
import { formatMoney } from "@/lib/format";
import { partyBalances } from "@/modules/finance/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("sales") };
}

export default async function SalesPage() {
  const user = await requirePermission("sales.view");
  const [t, tc, tn, locale, sales, customers, balances] = await Promise.all([
    getTranslations("sales"), getTranslations("common"), getTranslations("nav"), getLocale(),
    prisma.sale.findMany({ include: { customer: true, lines: { select: { kind: true, costOfSales: true } }, allocations: { select: { amount: true } } }, orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }], take: 200 }),
    prisma.customer.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), partyBalances("customer"),
  ]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const year = new Date().getFullYear();
  const ytd = sales.filter((s) => s.saleDate.getUTCFullYear() === year).reduce((a, s) => a.plus(d(s.total)), d(0));
  const owed = [...balances.values()].reduce((a, b) => a.plus(b), d(0));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={tn("sales")} actions={<>
        {can(user, "sales.manage") && <Link href="/sales/new" className={buttonVariants()}><Plus />{t("newSale")}</Link>}
        {can(user, "finance.manage") && <Link href="/finance/payments/new?direction=IN" className={buttonVariants({ variant: "outline" })}><HandCoins />{t("receive")}</Link>}
        <Link href="/sales/leases" className={buttonVariants({ variant: "outline" })}><Landmark />{t("leases")}</Link>
      </>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("salesYtd", { year })} value={m(ytd)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("owedToUs")} value={m(owed)} basis="actual" basisLabel={tc("actual")} />
      </div>
      <Card>
        <CardHeader><CardTitle>{t("sales")}</CardTitle></CardHeader>
        {sales.length ? (
          <Table>
            <THead><tr><TH>{t("number")}</TH><TH>{t("date")}</TH><TH>{t("customer")}</TH><TH>{t("type")}</TH><TH className="text-end">{t("total")}</TH><TH className="text-end">{t("received")}</TH><TH className="text-end">{t("due")}</TH></tr></THead>
            <TBody>
              {sales.map((s) => {
                const recv = s.allocations.reduce((a, x) => a.plus(d(x.amount)), d(0));
                const due = d(s.total).minus(recv);
                return (
                  <tr key={s.id}>
                    <TD className="font-medium tabular-nums" dir="ltr">{s.number}</TD>
                    <TD className="tabular-nums" dir="ltr">{formatDate(s.saleDate)}</TD>
                    <TD><Link href={`/sales/customers/${s.customerId}`} className="hover:underline">{s.customer.name}</Link></TD>
                    <TD>{[...new Set(s.lines.map((l) => l.kind))].map((k) => <Badge key={k} className="me-1">{t(`kind_${k}`)}</Badge>)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{m(s.total)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{m(recv)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{due.gt(0) ? <span className="font-medium">{m(due)}</span> : <Badge variant="actual">{t("paidInFull")}</Badge>}</TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        ) : <EmptyState>{t("none")}</EmptyState>}
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("customers")}</CardTitle></CardHeader>
        {customers.length ? (
          <Table>
            <THead><tr><TH>{t("customer")}</TH><TH className="text-end">{t("owes")}</TH></tr></THead>
            <TBody>
              {customers.map((c) => (
                <tr key={c.id}><TD><Link href={`/sales/customers/${c.id}`} className="font-medium hover:underline">{c.name}</Link></TD><TD className="text-end tabular-nums" dir="ltr">{m(balances.get(c.id) ?? 0)}</TD></tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noCustomers")}</EmptyState>}
      </Card>
    </div>
  );
}
