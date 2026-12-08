import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle, ArrowLeftRight, Plus, Scale, Tag, Users } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { listAnimals, listGroups, livestockSummary } from "@/modules/livestock/queries";
import { prisma } from "@/core/db";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("livestock") };
}

export default async function LivestockPage({ searchParams }: { searchParams: Promise<{ group?: string }> }) {
  const user = await requirePermission("livestock.view");
  const { group } = await searchParams;
  const showMoney = can(user, "finance.view_amounts");
  const manage = can(user, "livestock.manage");
  const [t, tc, tn, tg, locale, summary, groups, animals, unverified] = await Promise.all([
    getTranslations("livestock"), getTranslations("common"), getTranslations("nav"), getTranslations("groups"), getLocale(),
    livestockSummary(), listGroups(), listAnimals({ groupId: group }),
    prisma.purchase.count({ where: { verification: "UNVERIFIED" } }),
  ]);
  const m = (v: Parameters<typeof formatMoney>[0]) => (v === null || v === undefined ? "—" : showMoney ? formatMoney(v, locale, 0) : "•••");
  const n = (v: Parameters<typeof formatNumber>[0], dp = 0) => (v === null || v === undefined ? "—" : formatNumber(v, locale, dp));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={tn("livestock")}
        actions={manage && (
          <>
            <Link href="/livestock/purchase" className={buttonVariants()}><Plus />{t("newPurchase")}</Link>
            <Link href="/livestock/weigh-in" className={buttonVariants({ variant: "outline" })}><Scale />{t("weighIn")}</Link>
            <Link href="/livestock/transfer" className={buttonVariants({ variant: "outline" })}><ArrowLeftRight />{t("transfer")}</Link>
            <Link href="/livestock/groups" className={buttonVariants({ variant: "outline" })}><Users />{t("groups")}</Link>
            <Link href="/livestock/market-prices" className={buttonVariants({ variant: "outline" })}><Tag />{t("marketPrices")}</Link>
          </>
        )}
      />

      {unverified > 0 && (
        <Link href="/purchasing" className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm hover:bg-warning/20">
          <AlertTriangle className="size-4 text-warning" /> {t("unverifiedPurchases", { count: unverified })}
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
        <KpiCard label={t("totalHeads")} value={n(summary.heads)} />
        <KpiCard label={t("totalWeight")} value={`${n(summary.totalWeight)} ${tc("kg")}`} />
        <KpiCard label={t("avgWeight")} value={`${n(summary.avgWeight)} ${tc("kg")}`} />
        <KpiCard label={t("avgAdg")} value={`${n(summary.avgAdg, 2)} ${tc("kg")}`} />
        <KpiCard label={t("totalCost")} value={m(summary.totalCost)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("estimatedValue")} value={m(summary.estimatedValue)} basis="estimated" basisLabel={tc("estimated")} />
      </div>

      <Card>
        <CardHeader><CardTitle>{t("groups")}</CardTitle></CardHeader>
        {groups.length ? (
          <Table>
            <THead><tr>
              <TH>{t("group")}</TH><TH>{t("species")}</TH><TH className="text-end">{t("heads")}</TH><TH className="text-end">{t("avgWeight")}</TH>
              <TH className="text-end">{t("avgAdg")}</TH><TH className="text-end">{t("totalCost")}</TH><TH className="text-end">{t("estimatedValue")}</TH><TH>{t("feedPlan")}</TH>
            </tr></THead>
            <TBody>
              {groups.map((g) => (
                <tr key={g.id} className={g.id === group ? "bg-accent/40" : undefined}>
                  <TD><Link className="font-medium hover:underline" dir="ltr" href={`/livestock/groups/${g.id}`} title={tg("openBatch")}>{g.code}</Link> <Link className="text-muted-foreground hover:underline" href={g.id === group ? "/livestock" : `/livestock?group=${g.id}`} title={tg("filterAnimals")}>{g.name}</Link></TD>
                  <TD>{locale === "ar" ? g.speciesNameAr ?? g.speciesName : g.speciesName}</TD>
                  <TD className="text-end tabular-nums">{g.heads}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{n(g.avgWeight)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{n(g.avgAdg, 2)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(g.totalCost)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(g.estimatedValue)}</TD>
                  <TD>{g.hasPlan ? <Badge variant="actual">{t("planActive")}</Badge> : <Link href="/feed/plans/new" className="text-xs text-primary hover:underline">{t("addPlan")}</Link>}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noGroups")}</EmptyState>}
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("animals")}{group ? ` · ${groups.find((g) => g.id === group)?.code ?? ""}` : ""}</CardTitle></CardHeader>
        {animals.length ? (
          <Table>
            <THead><tr>
              <TH>{t("tag")}</TH><TH>{t("group")}</TH><TH>{t("arrived")}</TH><TH className="text-end">{t("arrivalWeight")}</TH><TH className="text-end">{t("currentWeight")}</TH>
              <TH className="text-end">{t("adg")}</TH><TH className="text-end">{t("days")}</TH><TH className="text-end">{t("cost")}</TH><TH className="text-end">{t("estimatedValue")}</TH><TH />
            </tr></THead>
            <TBody>
              {animals.map((a) => (
                <tr key={a.id}>
                  <TD><Link className="font-medium hover:underline" dir="ltr" href={`/livestock/${a.id}`}>{a.tag}</Link></TD>
                  <TD className="text-muted-foreground">{a.groupId ? <Link className="hover:underline" dir="ltr" href={`/livestock/groups/${a.groupId}`}>{a.groupCode}</Link> : "—"}</TD>
                  <TD className="tabular-nums" dir="ltr">{formatDate(a.purchaseDate)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{n(a.arrivalWeight)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{n(a.currentWeight)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{n(a.lifetimeAdg, 2)}</TD>
                  <TD className="text-end tabular-nums">{a.daysOnFarm ?? "—"}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(a.totalCost)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(a.estimatedValue)}</TD>
                  <TD>{a.verification === "UNVERIFIED" && <Badge variant="estimated">{t("unverified")}</Badge>}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noAnimals")}</EmptyState>}
      </Card>
      <p className="text-xs text-muted-foreground">{t("costNote")}</p>
    </div>
  );
}
