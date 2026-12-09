import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { getAnimal } from "@/modules/livestock/queries";
import { animalFeedByIngredient } from "@/modules/livestock/costs";
import { roundMoney, sum } from "@/core/money";
import { prisma } from "@/core/db";
import { formatDate, isoDate } from "@/core/dates";
import { formatMoney, formatNumber } from "@/lib/format";
import { PageHeader } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { WeightChart } from "@/components/livestock/weight-chart";
import { AnimalEditForm } from "@/components/livestock/small-forms";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = /^[0-9a-f-]{36}$/.test(id) ? await prisma.animal.findUnique({ where: { id }, select: { tag: true } }) : null;
  return { title: a?.tag ?? "Animal" };
}

export default async function AnimalPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("livestock.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const found = await getAnimal(id);
  if (!found) notFound();
  const { animal: a, row } = found;
  const [t, tc, tn, locale, breeds, feed] = await Promise.all([
    getTranslations("animal"), getTranslations("common"), getTranslations("nav"), getLocale(),
    prisma.breed.findMany({ where: { speciesId: a.speciesId, deletedAt: null }, orderBy: { name: "asc" } }),
    animalFeedByIngredient(prisma, a.id),
  ]);
  const otherCost = roundMoney(row.operating.minus(sum(feed.map((x) => x.cost))));
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (v === null || v === undefined ? "—" : showMoney ? formatMoney(v, locale) : "•••");
  const n = (v: Parameters<typeof formatNumber>[0], dp = 0) => (v === null || v === undefined ? "—" : formatNumber(v, locale, dp));
  const weights = a.weights;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`${a.tag}`}
        section={tn("livestock")} back="/livestock"
        actions={<div className="flex gap-2">{a.verification === "UNVERIFIED" && <Badge variant="estimated">{t("unverified")}</Badge>}<Badge>{t(`status_${a.status}`)}</Badge></div>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label={t("currentWeight")} value={`${n(row.currentWeight)} ${tc("kg")}`} />
        <KpiCard label={t("lifetimeAdg")} value={`${n(row.lifetimeAdg, 2)} ${tc("kg")}`} />
        <KpiCard label={t("latestAdg")} value={`${n(row.latestAdg, 2)} ${tc("kg")}`} />
        <KpiCard label={t("daysOnFarm")} value={n(row.daysOnFarm)} />
        <KpiCard label={t("acquisition")} value={m(row.acquisition)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("operating")} value={m(row.operating)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("totalCost")} value={m(row.totalCost)} basis="actual" basisLabel={tc("actual")} />
        <KpiCard label={t("estimatedValue")} value={m(row.estimatedValue)} basis="estimated" basisLabel={tc("estimated")}
          tone={row.estimatedMargin ? (row.estimatedMargin.isNeg() ? "negative" : "positive") : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>{t("weightHistory")}</CardTitle></CardHeader>
          <CardContent>
            {weights.length > 1
              ? <WeightChart label={t("weight")} unit={tc("kg")} data={weights.map((w) => ({ date: isoDate(w.weighDate), kg: Number(w.weightKg) }))} />
              : <p className="text-sm text-muted-foreground">{t("needTwoWeights")}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("details")}</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{t("species")}</dt><dd>{locale === "ar" ? a.species.nameAr ?? a.species.name : a.species.name}</dd>
              <dt className="text-muted-foreground">{t("group")}</dt><dd>{a.currentGroup ? <Link className="hover:underline" dir="ltr" href={`/livestock/groups/${a.currentGroup.id}`}>{a.currentGroup.code}</Link> : "—"}</dd>
              <dt className="text-muted-foreground">{t("sex")}</dt><dd>{t(a.sex === "MALE" ? "male" : "female")}</dd>
              <dt className="text-muted-foreground">{t("breed")}</dt><dd>{a.breed?.name ?? "—"}</dd>
              <dt className="text-muted-foreground">{t("arrived")}</dt><dd dir="ltr" className="text-start">{formatDate(a.purchaseDate)}</dd>
              <dt className="text-muted-foreground">{t("supplier")}</dt><dd>{a.supplier?.name ?? "—"}</dd>
              <dt className="text-muted-foreground">{t("purchase")}</dt><dd dir="ltr" className="text-start">{a.purchaseLine?.purchase.number ?? "—"}</dd>
              <dt className="text-muted-foreground">{t("costPerKgGained")}</dt><dd dir="ltr" className="text-start">{m(row.costPerKgGained)}</dd>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>{t("costBreakdown")}</CardTitle></CardHeader>
        <Table>
          <TBody>
            <tr><TD>{t("acquisition")}</TD><TD /><TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(row.acquisition)}</TD></tr>
            {feed.map((x) => (
              <tr key={x.ingredientId}>
                <TD>{t("feedCost", { name: locale === "ar" && x.nameAr ? x.nameAr : x.name })}</TD>
                <TD className="text-end tabular-nums text-muted-foreground rtl:text-left" dir="ltr">{t("feedKg", { kg: n(x.kg, 1) })}</TD>
                <TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(x.cost)}</TD>
              </tr>
            ))}
            <tr><TD>{t("otherCost")}</TD><TD /><TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(otherCost)}</TD></tr>
            <tr className="bg-muted/40 font-semibold"><TD>{t("totalCost")}</TD><TD /><TD className="text-end tabular-nums rtl:text-left" dir="ltr">{m(row.totalCost)}</TD></tr>
          </TBody>
        </Table>
        <p className="p-4 pt-2 text-xs text-muted-foreground">{t("splitNote")}</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("weighIns")}</CardTitle></CardHeader>
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH className="text-end">{t("weight")}</TH><TH className="text-end">{t("gain")}</TH><TH>{t("method")}</TH></tr></THead>
            <TBody>
              {[...weights].reverse().map((w, i, arr) => {
                const prev = arr[i + 1];
                return (
                  <tr key={w.id}>
                    <TD className="tabular-nums" dir="ltr">{formatDate(w.weighDate)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{n(w.weightKg, 1)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{prev ? n(Number(w.weightKg) - Number(prev.weightKg), 1) : ""}</TD>
                    <TD>{w.isArrival ? t("arrival") : t(w.method === "SCALE" ? "scale" : "estimate")}</TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("groupHistory")}</CardTitle></CardHeader>
          <Table>
            <THead><tr><TH>{t("group")}</TH><TH>{t("from")}</TH><TH>{t("to")}</TH><TH>{t("reason")}</TH></tr></THead>
            <TBody>
              {a.memberships.map((ms) => (
                <tr key={ms.id}>
                  <TD dir="ltr" className="text-start">{ms.group.code}</TD>
                  <TD className="tabular-nums" dir="ltr">{formatDate(ms.fromDate)}</TD>
                  <TD className="tabular-nums" dir="ltr">{ms.toDate ? formatDate(ms.toDate) : t("current")}</TD>
                  <TD className="text-muted-foreground">{ms.reason}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>

      {can(user, "livestock.manage") && (
        <Card>
          <CardHeader><CardTitle>{t("edit")}</CardTitle></CardHeader>
          <CardContent>
            <AnimalEditForm
              breeds={breeds.map((b) => ({ id: b.id, name: b.name }))}
              animal={{ id: a.id, tag: a.tag, sex: a.sex, breedId: a.breedId ?? "", birthDate: a.birthDate ? formatDate(a.birthDate) : "", estimatedAgeMonths: a.estimatedAgeMonths?.toString() ?? "", notes: a.notes ?? "" }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
