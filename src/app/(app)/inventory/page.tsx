import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck, PackageMinus, PackagePlus, Pencil, Plus, Warehouse } from "lucide-react";
import { DeleteItemButton } from "@/components/inventory/delete-item-button";
import { requirePermission, can } from "@/core/auth/session";
import { listItems } from "@/modules/inventory/queries";
import { formatMoney, formatNumber } from "@/lib/format";
import { d } from "@/core/money";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("inventory") };
}

export default async function InventoryPage() {
  const user = await requirePermission("inventory.view");
  const [t, tu, tc, tn, locale, items] = await Promise.all([getTranslations("inventory"), getTranslations("units"), getTranslations("common"), getTranslations("nav"), getLocale(), listItems()]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const manage = can(user, "inventory.manage");
  const total = items.reduce((a, i) => a.plus(i.value), d(0));
  const low = items.filter((i) => i.low).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={tn("inventory")} actions={manage && (
        <>
          <Link href="/inventory/receive" className={buttonVariants()}><PackagePlus />{t("receive")}</Link>
          <Link href="/inventory/issue" className={buttonVariants({ variant: "outline" })}><PackageMinus />{t("issue")}</Link>
          {can(user, "inventory.adjust") && <Link href="/inventory/count" className={buttonVariants({ variant: "outline" })}><ClipboardCheck />{t("count")}</Link>}
          <Link href="/inventory/opening" className={buttonVariants({ variant: "outline" })}><Warehouse />{t("opening")}</Link>
          <Link href="/inventory/new" className={buttonVariants({ variant: "outline" })}><Plus />{t("newItem")}</Link>
        </>
      )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("items")} value={formatNumber(items.length, locale)} />
        <KpiCard label={t("stockValue")} value={m(total)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("lowStock")} value={formatNumber(low, locale)} tone={low ? "negative" : undefined} />
      </div>
      <Card>
        {items.length ? (
          <Table>
            <THead><tr>
              <TH>{t("item")}</TH><TH>{t("category")}</TH><TH className="text-end">{t("quantity")}</TH><TH className="text-end">{t("price")}</TH><TH className="text-end">{t("avgCost")}</TH>
              <TH className="text-end">{t("value")}</TH><TH className="text-end">{t("dailyUse")}</TH><TH className="text-end">{t("daysLeft")}</TH><TH />{manage && <TH />}
            </tr></THead>
            <TBody>
              {items.map((i) => (
                <tr key={i.id}>
                  <TD><Link href={`/inventory/${i.id}`} className="font-medium hover:underline">{locale === "ar" && i.nameAr ? i.nameAr : i.name}</Link> <span className="text-xs text-muted-foreground" dir="ltr">{i.sku}</span></TD>
                  <TD className="text-muted-foreground">{locale === "ar" && i.categoryNameAr ? i.categoryNameAr : i.categoryName}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{formatNumber(i.quantity, locale, 1)} <span className="text-xs text-muted-foreground">{tu(i.unit)}</span></TD>
                  <TD className="text-end tabular-nums" dir="ltr">{i.lastPurchasePrice ? (showMoney ? formatMoney(i.lastPurchasePrice, locale, 2) : "•••") : "—"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{showMoney ? formatMoney(i.avgCost, locale, 2) : "•••"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(i.value)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{i.dailyUse ? formatNumber(i.dailyUse, locale, 1) : "—"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{i.daysLeft ? formatNumber(i.daysLeft, locale, 0) : "—"}</TD>
                  <TD>{i.low && <Badge variant="danger">{t("low")}</Badge>}</TD>
                  {manage && (
                    <TD>
                      <div className="flex items-start justify-end gap-1">
                        <Link href={`/inventory/${i.id}/edit`} aria-label={`${t("edit")} ${i.name}`} title={t("edit")} className={buttonVariants({ variant: "outline", size: "sm" })}><Pencil /></Link>
                        <DeleteItemButton id={i.id} name={i.name} compact />
                      </div>
                    </TD>
                  )}
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("none")}</EmptyState>}
      </Card>
      <p className="text-xs text-muted-foreground">{t("note")}</p>
    </div>
  );
}
