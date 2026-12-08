import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { listGroups } from "@/modules/livestock/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { GroupForm } from "@/components/livestock/small-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("groups"))("title") };
}

export default async function Page() {
  const user = await requirePermission("livestock.view");
  const [t, tn, locale, species, groups] = await Promise.all([
    getTranslations("groups"), getTranslations("nav"), getLocale(),
    prisma.species.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }), listGroups(),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("livestock")} back="/livestock" />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {can(user, "livestock.manage") && (
        <Card><CardHeader><CardTitle>{t("new")}</CardTitle></CardHeader><CardContent><GroupForm defaultDate={formatDate(todayCairo())} species={species.map((s) => ({ id: s.id, key: s.key, name: s.name, nameAr: s.nameAr }))} /></CardContent></Card>
      )}
      <Card>
        {groups.length ? (
          <Table>
            <THead><tr><TH>{t("code")}</TH><TH>{t("name")}</TH><TH>{t("species")}</TH><TH>{t("startDate")}</TH><TH>{t("projectedSale")}</TH><TH className="text-end">{t("heads")}</TH></tr></THead>
            <TBody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <TD className="font-medium" dir="ltr"><Link href={`/livestock/groups/${g.id}`} className="hover:underline">{g.code}</Link></TD><TD>{g.name}</TD>
                  <TD>{locale === "ar" ? g.speciesNameAr ?? g.speciesName : g.speciesName}</TD>
                  <TD className="tabular-nums" dir="ltr">{formatDate(g.startDate)}</TD>
                  <TD className="tabular-nums" dir="ltr">{formatDate(g.projectedSaleDate) || "—"}</TD>
                  <TD className="text-end tabular-nums">{g.heads}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("none")}</EmptyState>}
      </Card>
    </div>
  );
}
