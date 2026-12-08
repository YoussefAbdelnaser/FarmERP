import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { getDashboardData } from "@/modules/dashboard/queries";
import { livestockSummary } from "@/modules/livestock/queries";
import { listItems } from "@/modules/inventory/queries";
import Link from "next/link";
import { formatMoney, formatNumber } from "@/lib/format";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export async function generateMetadata() {
  return { title: (await getTranslations("dashboard"))("title") };
}

export default async function DashboardPage() {
  const user = await requirePermission("dashboard.view");
  const showMoney = can(user, "finance.view_amounts");
  const [t, tc, locale, data] = await Promise.all([getTranslations("dashboard"), getTranslations("common"), getLocale(), getDashboardData()]);
  const [herd, feedItems] = await Promise.all([livestockSummary(), listItems({ feedOnly: true })]);
  const n = (v: Parameters<typeof formatNumber>[0], dp = 0) => (v === null || v === undefined ? "—" : formatNumber(v, locale, dp));
  const shortFeed = feedItems.filter((i) => i.daysLeft && i.daysLeft.lt(14));
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const actual = tc("actual");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("title")}</h1>
        <p className="text-xs text-muted-foreground">{t("basisNote")}</p>
      </div>

      {data.unverified > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm">
          <AlertTriangle className="size-4 text-warning" /> {t("unverified", { count: data.unverified })}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted-foreground">{t("financial")}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label={t("cashBalance")} value={m(data.cash)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("receivables")} value={m(data.receivables)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("payables")} value={m(data.payables)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("livestockInvestment")} value={m(data.livestockInvestment)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("inventoryValue")} value={m(data.inventoryValue)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("revenueYtd")} value={m(data.revenueYtd)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("expensesYtd")} value={m(data.expensesYtd)} basis="actual" basisLabel={actual} />
          <KpiCard label={t("netYtd")} value={m(data.netYtd)} basis="actual" basisLabel={actual}
            tone={data.netYtd.isNegative() ? "negative" : data.netYtd.isZero() ? undefined : "positive"} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader><CardTitle>{t("revenueVsExpenses")} · {data.year}</CardTitle></CardHeader>
          <CardContent>
            {data.hasEntries && showMoney ? (
              <RevenueChart data={data.months} labels={{ revenue: t("revenue"), expenses: t("expenses") }} />
            ) : (
              <p className="py-16 text-center text-sm text-muted-foreground">{t("emptyLedger")}</p>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-3">
          <Card>
            <CardHeader><CardTitle>{t("livestockKpis")}</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between"><span>{t("totalAnimals")}</span><span className="font-semibold tabular-nums">{formatNumber(herd.heads, locale)}</span></div>
              {herd.bySpecies.map((a) => (
                <div key={a.name} className="flex justify-between text-muted-foreground">
                  <span>{locale === "ar" ? a.nameAr ?? a.name : a.name}</span>
                  <span className="tabular-nums">{a.heads}</span>
                </div>
              ))}
              {herd.heads > 0 && (
                <>
                  <div className="flex justify-between"><span>{t("totalWeight")}</span><span className="tabular-nums" dir="ltr">{n(herd.totalWeight)} {tc("kg")}</span></div>
                  <div className="flex justify-between"><span>{t("avgWeight")}</span><span className="tabular-nums" dir="ltr">{n(herd.avgWeight)} {tc("kg")}</span></div>
                  <div className="flex justify-between"><span>{t("avgAdg")}</span><span className="tabular-nums" dir="ltr">{n(herd.avgAdg, 2)} {tc("kg")}</span></div>
                  <div className="flex justify-between"><span>{t("estimatedHerdValue")}</span><span className="tabular-nums" dir="ltr">{herd.estimatedValue ? m(herd.estimatedValue) : "—"}</span></div>
                  {herd.dueWeighIn > 0 && <Link href="/livestock/weigh-in" className="text-primary hover:underline">{t("dueWeighIn", { count: herd.dueWeighIn })}</Link>}
                </>
              )}
              {herd.heads === 0 && <p className="text-muted-foreground">{tc("noData")}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("inventoryKpis")}</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between"><span>{t("lowStock")}</span><span className="font-semibold tabular-nums">{data.lowStock.length}</span></div>
              <div className="flex justify-between"><span>{t("expiring")}</span><span className="font-semibold tabular-nums">{data.expiringLots}</span></div>
              {feedItems.map((i) => (
                <div key={i.id} className="flex justify-between text-muted-foreground">
                  <span>{locale === "ar" && i.nameAr ? i.nameAr : i.name}</span>
                  <span className={shortFeed.includes(i) ? "font-medium text-destructive tabular-nums" : "tabular-nums"}>{i.daysLeft ? t("daysLeft", { n: n(i.daysLeft) }) : "—"}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
