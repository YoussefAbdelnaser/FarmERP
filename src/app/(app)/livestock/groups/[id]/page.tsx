import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { resolvePeriod } from "@/core/calc/report-period";
import { listAnimals, listGroups } from "@/modules/livestock/queries";
import { buildFeedReport } from "@/modules/reports/feed";
import { formatMoney, formatNumber } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { BatchFeedSection, localName, type Fmt } from "@/components/reports/feed-sections";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = UUID.test(id) ? await prisma.animalGroup.findUnique({ where: { id }, select: { code: true } }) : null;
  return { title: g?.code ?? "Batch" };
}

/** Batch (group) detail: herd figures, current animals and this month's feed (spec 4.6). */
export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("livestock.view");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const group = await prisma.animalGroup.findFirst({ where: { id, deletedAt: null }, include: { species: true } });
  if (!group) notFound();
  const period = resolvePeriod({}, todayCairo());
  const [t, tl, tf, tr, tc, locale, summary, animals, report] = await Promise.all([
    getTranslations("groups"), getTranslations("livestock"), getTranslations("reportFeed"), getTranslations("reports"), getTranslations("common"), getLocale(),
    listGroups().then((gs) => gs.find((g) => g.id === id)), listAnimals({ groupId: id }),
    buildFeedReport(prisma, { period, groupId: id }),
  ]);
  const f: Fmt = { locale, showMoney: can(user, "finance.view_amounts") };
  const m = (v: Parameters<typeof formatMoney>[0]) => (v === null || v === undefined ? "—" : f.showMoney ? formatMoney(v, locale) : "•••");
  const n = (v: Parameters<typeof formatNumber>[0], dp = 0) => (v === null || v === undefined ? "—" : formatNumber(v, locale, dp));
  const batch = report.species.flatMap((s) => s.batches).find((b) => b.id === id);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t("detailTitle", { code: group.code })} section={t("title")} back="/livestock/groups"
        actions={<div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{group.name} · {localName(group.species, f)}</span>
          <Badge variant={group.status === "ACTIVE" ? "actual" : "muted"}>{tf(`batchStatus_${group.status}`)}</Badge>
        </div>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={tl("heads")} value={n(summary?.heads ?? 0)} />
        <KpiCard label={tl("avgWeight")} value={`${n(summary?.avgWeight)} ${tc("kg")}`} />
        <KpiCard label={tl("avgAdg")} value={`${n(summary?.avgAdg, 2)} ${tc("kg")}`} />
        <KpiCard label={tl("totalCost")} value={m(summary?.totalCost)} basis="actual" basisLabel={tc("actual")} />
      </div>
      <Card>
        <CardContent className="pt-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-muted-foreground">{t("startDate")}</dt><dd className="tabular-nums" dir="ltr" style={{ unicodeBidi: "plaintext" }}>{formatDate(group.startDate)}</dd></div>
            <div><dt className="text-muted-foreground">{t("projectedSale")}</dt><dd className="tabular-nums" dir="ltr" style={{ unicodeBidi: "plaintext" }}>{formatDate(group.projectedSaleDate) || "—"}</dd></div>
            <div><dt className="text-muted-foreground">{t("expectedPrice")}</dt><dd className="tabular-nums" dir="ltr" style={{ unicodeBidi: "plaintext" }}>{group.expectedPricePerKg ? m(group.expectedPricePerKg) : "—"}</dd></div>
            <div><dt className="text-muted-foreground">{tl("estimatedValue")}</dt><dd className="tabular-nums" dir="ltr" style={{ unicodeBidi: "plaintext" }}>{m(summary?.estimatedValue)} <Badge variant="estimated">{tc("estimated")}</Badge></dd></div>
          </dl>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{tf("thisMonth")}</h2>
        {can(user, "reports.view") && (
          <Link href={`/reports/feed?batch=${id}`} className={buttonVariants({ variant: "outline" })}>{tf("fullReport")}<ArrowRight className="rtl:rotate-180" /></Link>
        )}
      </div>
      {batch ? <BatchFeedSection batch={batch} report={report} f={f} showPlanned={false} />
        : <Card><EmptyState>{tr("noData")}</EmptyState></Card>}

      <Card>
        <CardHeader><CardTitle>{t("currentAnimals")}</CardTitle></CardHeader>
        {animals.length ? (
          <Table>
            <THead><tr>
              <TH>{tl("tag")}</TH><TH>{tl("arrived")}</TH><TH className="text-end">{tl("arrivalWeight")}</TH><TH className="text-end">{tl("currentWeight")}</TH>
              <TH className="text-end">{tl("adg")}</TH><TH className="text-end">{tl("cost")}</TH><TH className="text-end">{tl("estimatedValue")}</TH>
            </tr></THead>
            <TBody>
              {animals.map((a) => (
                <tr key={a.id}>
                  <TD><Link className="font-medium hover:underline" dir="ltr" href={`/livestock/${a.id}`}>{a.tag}</Link></TD>
                  <TD className="tabular-nums rtl:text-right" dir="ltr">{formatDate(a.purchaseDate)}</TD>
                  <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{n(a.arrivalWeight)}</TD>
                  <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{n(a.currentWeight)}</TD>
                  <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{n(a.lifetimeAdg, 2)}</TD>
                  <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(a.totalCost)}</TD>
                  <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(a.estimatedValue)}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{tl("noAnimals")}</EmptyState>}
      </Card>
      <p className="text-xs text-muted-foreground">{tl("costNote")}</p>
    </div>
  );
}
