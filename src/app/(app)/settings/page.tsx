import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, formatNumber } from "@/lib/format";
import { m2ToFeddan } from "@/core/units";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";

export async function generateMetadata() {
  return { title: (await getTranslations("settings"))("title") };
}

export default async function SettingsPage() {
  await requirePermission("settings.manage");
  const [t, locale] = await Promise.all([getTranslations("settings"), getLocale()]);
  const [farm, users, roles, cash] = await Promise.all([
    prisma.farm.findFirst(),
    prisma.user.findMany({ where: { deletedAt: null }, include: { roles: { include: { role: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.role.findMany({ include: { _count: { select: { permissions: true, users: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.cashAccount.findMany({ include: { account: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>{t("farm")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            <div className="font-medium">{farm?.name}</div>
            {farm?.location && <div className="text-muted-foreground">{farm.location}</div>}
            {farm?.totalAreaM2 && <div>{t("area")}: <span dir="ltr">{formatNumber(m2ToFeddan(farm.totalAreaM2), locale, 2)}</span> {locale === "ar" ? "فدان" : "feddan"}</div>}
            {farm && <div>{t("recordsStart")}: <span dir="ltr">{formatDate(farm.recordsStartDate)}</span></div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("cashAccounts")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-1.5 text-sm">
            {cash.map((c) => (
              <div key={c.id} className="flex justify-between"><span>{locale === "ar" ? c.account.nameAr ?? c.name : c.name}</span><span className="text-muted-foreground tabular-nums">{c.account.code}</span></div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("users")}</CardTitle></CardHeader>
          <Table>
            <TBody>
              {users.map((u) => (
                <tr key={u.id}>
                  <TD>{u.name}</TD>
                  <TD className="text-muted-foreground" dir="ltr">{u.email}</TD>
                  <TD>{u.roles.map((r) => <Badge key={r.roleId}>{r.role.name}</Badge>)}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t("roles")}</CardTitle></CardHeader>
          <Table>
            <THead><tr><TH>{t("roles")}</TH><TH className="text-end" /></tr></THead>
            <TBody>
              {roles.map((r) => (
                <tr key={r.id}>
                  <TD><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.description}</div></TD>
                  <TD className="text-end text-muted-foreground">{t("permissions", { count: r._count.permissions })}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
