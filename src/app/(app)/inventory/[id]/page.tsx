import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Pencil, PackagePlus } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { getItem, listItems } from "@/modules/inventory/queries";
import { formatDate } from "@/core/dates";
import { formatMoney, formatNumber } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import { DeleteItemButton } from "@/components/inventory/delete-item-button";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("inventory.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [t, tu, tn, tm, locale, found, rows] = await Promise.all([
    getTranslations("inventory"), getTranslations("units"), getTranslations("nav"), getTranslations("movement"), getLocale(), getItem(id), listItems(),
  ]);
  if (!found) notFound();
  const { item, movements } = found;
  const row = rows.find((r) => r.id === id)!;
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const unit = tu(item.unit);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={locale === "ar" && item.nameAr ? item.nameAr : item.name} section={tn("inventory")} back="/inventory" actions={can(user, "inventory.manage") && (
        <>
          <Link href={`/inventory/receive?item=${id}`} className={buttonVariants()}><PackagePlus />{t("receive")}</Link>
          <Link href={`/inventory/${id}/edit`} className={buttonVariants({ variant: "outline" })}><Pencil />{t("edit")}</Link>
          <DeleteItemButton id={id} name={item.name} />
        </>
      )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <KpiCard label={t("quantity")} value={`${formatNumber(row.quantity, locale, 1)} ${unit}`} />
        <KpiCard label={t("price")} value={row.lastPurchasePrice ? (showMoney ? `${formatMoney(row.lastPurchasePrice, locale, 2)} / ${unit}` : "•••") : "—"} />
        <KpiCard label={t("avgCost")} value={showMoney ? formatMoney(row.avgCost, locale, 4) : "•••"} />
        <KpiCard label={t("value")} value={m(row.value)} />
        <KpiCard label={t("dailyUse")} value={row.dailyUse ? `${formatNumber(row.dailyUse, locale, 1)} ${unit}` : "—"} />
        <KpiCard label={t("daysLeft")} value={row.daysLeft ? formatNumber(row.daysLeft, locale) : "—"} tone={row.low ? "negative" : undefined} />
      </div>
      <Card>
        <CardHeader><CardTitle>{t("movements")}</CardTitle></CardHeader>
        {movements.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("reference")}</TH><TH>{t("type")}</TH><TH className="text-end">{t("in")}</TH><TH className="text-end">{t("out")}</TH><TH className="text-end">{t("unitCost")}</TH><TH className="text-end">{t("balance")}</TH><TH className="text-end">{t("avgAfter")}</TH><TH>{t("notes")}</TH></tr></THead>
            <TBody>
              {movements.map((l) => {
                const q = Number(l.quantity);
                return (
                  <tr key={l.id}>
                    <TD className="tabular-nums" dir="ltr">{formatDate(l.transaction.txnDate)}</TD>
                    <TD className="tabular-nums text-muted-foreground" dir="ltr">{l.transaction.number}</TD>
                    <TD>{tm(l.transaction.type)}{l.costCenter && <span className="text-muted-foreground"> · {l.costCenter.code}</span>}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{q > 0 ? formatNumber(q, locale, 3) : ""}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{q < 0 ? formatNumber(-q, locale, 3) : ""}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{showMoney ? formatMoney(l.unitCost, locale, 4) : "•••"}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{formatNumber(l.balanceQtyAfter, locale, 3)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{showMoney ? formatMoney(l.avgCostAfter, locale, 4) : "•••"}</TD>
                    <TD className="max-w-60 truncate text-muted-foreground">{l.negativeOverrideReason ?? l.transaction.notes}</TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noMovements")}</EmptyState>}
      </Card>
    </div>
  );
}
