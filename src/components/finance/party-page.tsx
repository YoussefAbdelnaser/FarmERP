import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { HandCoins } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { openPurchases, openSales, partyStatement } from "@/modules/finance/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import { PartyStatement } from "./statement";

/** Supplier or customer page: balance, open invoices and full statement. */
export async function PartyPage({ id, kind }: { id: string; kind: "supplier" | "customer" }) {
  const user = await requirePermission(kind === "supplier" ? "purchasing.view" : "sales.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const party = kind === "supplier" ? await prisma.supplier.findUnique({ where: { id } }) : await prisma.customer.findUnique({ where: { id } });
  if (!party) notFound();
  const [t, tn, locale, rows, open] = await Promise.all([
    getTranslations("statement"), getTranslations("nav"), getLocale(),
    partyStatement(kind === "supplier" ? { supplierId: id } : { customerId: id }),
    kind === "supplier" ? openPurchases(id) : openSales(id),
  ]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const balance = rows.at(-1)?.balance ?? 0;
  const back = kind === "supplier" ? "/purchasing" : "/sales";
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={party.name} section={tn(kind === "supplier" ? "purchasing" : "sales")} back={back} actions={can(user, "finance.manage") && (
        <Link href={`/finance/payments/new?direction=${kind === "supplier" ? "OUT" : "IN"}&party=${id}`} className={buttonVariants()}><HandCoins />{t(kind === "supplier" ? "pay" : "receive")}</Link>
      )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t(kind === "supplier" ? "weOwe" : "theyOwe")} value={m(balance)} />
      </div>
      <Card>
        <CardHeader><CardTitle>{t("open")}</CardTitle></CardHeader>
        {open.length ? (
          <Table>
            <THead><tr><TH>{t("entry")}</TH><TH>{t("date")}</TH><TH className="text-end">{t("total")}</TH><TH className="text-end">{t(kind === "supplier" ? "paid" : "received")}</TH><TH className="text-end">{t("due")}</TH></tr></THead>
            <TBody>
              {open.map((o) => (
                <tr key={o.id}>
                  <TD className="tabular-nums" dir="ltr">{o.number}</TD><TD className="tabular-nums" dir="ltr">{formatDate(o.date)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(o.total)}</TD><TD className="text-end tabular-nums" dir="ltr">{m(o.paid)}</TD>
                  <TD className="text-end font-medium tabular-nums" dir="ltr">{m(o.open)}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("nothingOpen")}</EmptyState>}
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("title")}</CardTitle></CardHeader>
        {showMoney ? <PartyStatement rows={rows} kind={kind} /> : <EmptyState>•••</EmptyState>}
      </Card>
    </div>
  );
}
