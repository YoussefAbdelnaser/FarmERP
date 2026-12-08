import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate } from "@/core/dates";
import { m2ToFeddanQirat } from "@/core/units";
import { formatMoney, formatNumber } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LeaseForm, BillRentForm } from "@/components/sales/lease-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("lease"))("title") };
}

export default async function Page() {
  const user = await requirePermission("sales.view");
  const [t, tn, locale, leases, customers, cash] = await Promise.all([
    getTranslations("lease"), getTranslations("nav"), getLocale(),
    prisma.landLease.findMany({ include: { tenant: true }, orderBy: { startDate: "desc" } }),
    prisma.customer.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const bills = await prisma.saleLine.findMany({ where: { kind: "LAND_RENT" }, include: { sale: { include: { allocations: true } } }, orderBy: { sale: { saleDate: "desc" } } });
  const manage = can(user, "sales.manage");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("sales")} back="/sales" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {leases.map((l) => {
        const mine = bills.filter((b) => b.description.includes(l.code));
        return (
          <Card key={l.id}>
            <CardHeader>
              <CardTitle>{l.tenant.name} · <span dir="ltr">{l.code}</span></CardTitle>
              <p className="text-sm text-muted-foreground" dir="auto">
                {t("summary", { feddans: formatNumber(m2ToFeddanQirat(Number(l.areaM2)).feddan, locale), start: formatDate(l.startDate), end: formatDate(l.endDate), rent: formatMoney(l.rentAmount, locale, 0), freq: t(l.frequency) })}
              </p>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {mine.length > 0 && (
                <ul className="text-sm">
                  {mine.map((b) => {
                    const recv = b.sale.allocations.reduce((a, x) => a + Number(x.amount), 0);
                    return <li key={b.id} className="flex flex-wrap justify-between gap-2 border-b py-1.5"><span>{b.description}</span><span className="tabular-nums" dir="ltr">{formatMoney(b.lineTotal, locale)} · {t("receivedSoFar", { amount: formatMoney(recv, locale) })}</span></li>;
                  })}
                </ul>
              )}
              {manage && <BillRentForm leaseId={l.id} rent={l.rentAmount.toString()} cashAccounts={cash.map((c) => ({ id: c.id, name: c.name }))} />}
            </CardContent>
          </Card>
        );
      })}
      {!leases.length && <Card><EmptyState>{t("none")}</EmptyState></Card>}
      {manage && <Card><CardHeader><CardTitle>{t("new")}</CardTitle></CardHeader><CardContent><LeaseForm customers={customers.map((c) => ({ id: c.id, name: c.name }))} /></CardContent></Card>}
    </div>
  );
}
