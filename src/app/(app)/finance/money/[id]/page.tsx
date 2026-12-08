import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { formatDate } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { moneyStatement } from "@/modules/finance/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("finance.view");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const st = await moneyStatement(id);
  if (!st) notFound();
  const [t, tn, locale] = await Promise.all([getTranslations("finance"), getTranslations("nav"), getLocale()]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const rows = [...st.rows].reverse();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={st.account.name} section={tn("finance")} back="/finance" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><KpiCard label={t("balance")} value={m(st.rows.at(-1)?.balance ?? 0)} /></div>
      <Card>
        {rows.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("number")}</TH><TH>{t("description")}</TH><TH className="text-end">{t("in")}</TH><TH className="text-end">{t("out")}</TH><TH className="text-end">{t("balance")}</TH><TH /></tr></THead>
            <TBody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <TD className="tabular-nums" dir="ltr">{formatDate(r.date)}</TD>
                  <TD className="tabular-nums text-muted-foreground" dir="ltr">{r.number}</TD>
                  <TD>{r.description}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{r.in.gt(0) ? m(r.in) : ""}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{r.out.gt(0) ? m(r.out) : ""}</TD>
                  <TD className="text-end font-medium tabular-nums" dir="ltr">{m(r.balance)}</TD>
                  <TD>{!r.verified && <Badge variant="estimated">{t("unverified")}</Badge>}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noMovements")}</EmptyState>}
      </Card>
    </div>
  );
}
