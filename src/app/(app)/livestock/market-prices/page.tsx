import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { MarketPriceForm } from "@/components/livestock/small-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("marketPrices"))("title") };
}

export default async function Page() {
  const user = await requirePermission("livestock.view");
  const [t, tn, locale, species, prices] = await Promise.all([
    getTranslations("marketPrices"), getTranslations("nav"), getLocale(),
    prisma.species.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.marketPrice.findMany({ include: { species: true }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }], take: 100 }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("livestock")} back="/livestock" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {can(user, "livestock.manage") && (
        <Card><CardContent className="pt-4"><MarketPriceForm defaultDate={formatDate(todayCairo())} species={species.map((s) => ({ id: s.id, key: s.key, name: s.name, nameAr: s.nameAr }))} /></CardContent></Card>
      )}
      <Card>
        <CardHeader><CardTitle>{t("history")}</CardTitle></CardHeader>
        {prices.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("species")}</TH><TH className="text-end">{t("pricePerKg")}</TH><TH>{t("source")}</TH></tr></THead>
            <TBody>
              {prices.map((p) => (
                <tr key={p.id}>
                  <TD className="tabular-nums" dir="ltr">{formatDate(p.effectiveDate)}</TD>
                  <TD>{locale === "ar" ? p.species.nameAr ?? p.species.name : p.species.name}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{formatMoney(p.pricePerKg, locale)}</TD>
                  <TD className="text-muted-foreground">{p.source}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("none")}</EmptyState>}
      </Card>
    </div>
  );
}
