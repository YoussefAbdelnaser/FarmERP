import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { CalendarClock, ClipboardList, History, Plus } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { listItems } from "@/modules/inventory/queries";
import { listPlans, recentRuns } from "@/modules/feed/queries";
import { formatDate, todayCairo } from "@/core/dates";
import { formatMoney, formatNumber } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("feed") };
}

export default async function FeedPage() {
  const user = await requirePermission("feed.view");
  const [t, tu, tn, locale, items, plans, runs] = await Promise.all([
    getTranslations("feed"), getTranslations("units"), getTranslations("nav"), getLocale(), listItems({ feedOnly: true }), listPlans(), recentRuns(undefined, 30),
  ]);
  const showMoney = can(user, "finance.view_amounts");
  const today = todayCairo();
  const manage = can(user, "feed.manage");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={tn("feed")} actions={manage && (
        <>
          <Link href="/feed/daily" className={buttonVariants()}><ClipboardList />{t("daily")}</Link>
          <Link href="/feed/plans/new" className={buttonVariants({ variant: "outline" })}><Plus />{t("newPlan")}</Link>
          <Link href="/feed/backfill" className={buttonVariants({ variant: "outline" })}><History />{t("backfill")}</Link>
        </>
      )} />

      <Card>
        <CardHeader><CardTitle>{t("stock")}</CardTitle></CardHeader>
        {items.length ? (
          <Table>
            <THead><tr><TH>{t("ingredient")}</TH><TH className="text-end">{t("inStock")}</TH><TH className="text-end">{t("dailyUse")}</TH><TH className="text-end">{t("daysLeft")}</TH><TH className="text-end">{t("avgCost")}</TH><TH>{t("nutrition")}</TH></tr></THead>
            <TBody>
              {items.map((i) => (
                <tr key={i.id}>
                  <TD><Link href={`/inventory/${i.id}`} className="font-medium hover:underline">{locale === "ar" && i.nameAr ? i.nameAr : i.name}</Link></TD>
                  <TD className="text-end tabular-nums" dir="ltr">{formatNumber(i.quantity, locale, 0)} {tu(i.unit)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{i.dailyUse ? formatNumber(i.dailyUse, locale, 1) : "—"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{i.daysLeft ? <span className={i.daysLeft.lt(7) ? "font-medium text-destructive" : undefined}>{formatNumber(i.daysLeft, locale)}</span> : "—"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{showMoney ? formatMoney(i.avgCost, locale, 2) : "•••"}</TD>
                  <TD>{i.low && <Badge variant="danger">{t("low")}</Badge>}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noIngredients")} <Link className="text-primary hover:underline" href="/inventory/new">{t("addIngredient")}</Link></EmptyState>}
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("plans")}</CardTitle></CardHeader>
        {plans.length ? (
          <Table>
            <THead><tr><TH>{t("plan")}</TH><TH>{t("group")}</TH><TH>{t("currentPhase")}</TH><TH>{t("phases")}</TH><TH /></tr></THead>
            <TBody>
              {plans.map((p) => {
                const cur = p.phases.find((ph) => ph.startDate <= today && (!ph.endDate || ph.endDate >= today));
                return (
                  <tr key={p.id}>
                    <TD><Link href={`/feed/plans/${p.id}`} className="font-medium hover:underline">{p.name}</Link></TD>
                    <TD dir="ltr" className="text-start">{p.group.code}</TD>
                    <TD>{cur ? `${cur.name} · ${cur.items.map((i) => `${locale === "ar" && i.ingredient.item.nameAr ? i.ingredient.item.nameAr : i.ingredient.item.name} ${Number(i.qtyPerHeadPerDay)}`).join(", ")}` : "—"}</TD>
                    <TD className="tabular-nums">{p.phases.map((ph) => `${formatDate(ph.startDate).slice(0, 5)}→${ph.endDate ? formatDate(ph.endDate).slice(0, 5) : "…"}`).join("  ")}</TD>
                    <TD>{p.isActive ? <Badge variant="actual">{t("active")}</Badge> : <Badge>{t("inactive")}</Badge>}</TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noPlans")}</EmptyState>}
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" />{t("recent")}</CardTitle></CardHeader>
        {runs.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("group")}</TH><TH className="text-end">{t("heads")}</TH><TH>{t("fed")}</TH><TH className="text-end">{t("cost")}</TH></tr></THead>
            <TBody>
              {runs.map((r) => {
                const cost = r.lines.reduce((a, l) => a + Number(l.totalCost ?? 0), 0);
                const dev = r.lines.some((l) => !l.plannedQty.equals(l.actualQty));
                return (
                  <tr key={r.id}>
                    <TD className="tabular-nums" dir="ltr">{formatDate(r.feedDate)}</TD>
                    <TD dir="ltr" className="text-start">{r.group.code}</TD>
                    <TD className="text-end tabular-nums">{r.headCount}</TD>
                    <TD className="text-muted-foreground">
                      {r.lines.map((l) => `${locale === "ar" && l.ingredient.item.nameAr ? l.ingredient.item.nameAr : l.ingredient.item.name} ${formatNumber(l.actualQty, locale, 0)}`).join(", ")}
                      {dev && <Badge variant="estimated" className="ms-2">{t("deviation")}</Badge>}
                    </TD>
                    <TD className="text-end tabular-nums" dir="ltr">{showMoney ? formatMoney(cost, locale) : "•••"}</TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noRuns")}</EmptyState>}
      </Card>
    </div>
  );
}
