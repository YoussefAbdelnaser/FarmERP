import { getLocale, getTranslations } from "next-intl/server";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { trialBalance } from "@/core/ledger/balances";
import { formatMoney } from "@/lib/format";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return { title: (await getTranslations("accounts"))("title") };
}

/** Chart of accounts with live balances (verified entries). Full finance module arrives in Phase 3. */
export default async function FinancePage() {
  const user = await requirePermission("finance.view");
  const showMoney = can(user, "finance.view_amounts");
  const [t, tn, locale] = await Promise.all([getTranslations("accounts"), getTranslations("nav"), getLocale()]);
  const accounts = await prisma.account.findMany({ orderBy: { code: "asc" } });
  const balances = new Map((await trialBalance(prisma)).map((r) => [r.account.id, r.balance]));
  const depth = new Map<string, number>();
  for (const a of accounts) depth.set(a.id, a.parentId ? (depth.get(a.parentId) ?? 0) + 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <a href="/finance" className="text-sm text-muted-foreground hover:text-foreground">{tn("finance")}</a>
        <h1 className="text-xl font-semibold">{t("title")}</h1>
      </div>
      <Card>
        <Table>
          <THead>
            <tr><TH className="w-24">{t("code")}</TH><TH>{t("name")}</TH><TH className="w-32">{t("type")}</TH><TH className="w-44 text-end">{t("balance")}</TH></tr>
          </THead>
          <TBody>
            {accounts.map((a) => {
              const header = !a.isPostable;
              return (
                <tr key={a.id} className={cn(header && "bg-muted/30")}>
                  <TD className="tabular-nums text-muted-foreground">{a.code}</TD>
                  <TD className={cn(header && "font-semibold")} style={{ paddingInlineStart: `${0.75 + (depth.get(a.id) ?? 0) * 1.25}rem` }}>
                    {locale === "ar" ? a.nameAr ?? a.name : a.name}
                    {a.systemKey && <Badge className="ms-2">{t("system")}</Badge>}
                  </TD>
                  <TD className="text-muted-foreground">{t(a.type)}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">
                    {header ? "" : showMoney ? formatMoney(balances.get(a.id) ?? 0, locale) : "•••"}
                  </TD>
                </tr>
              );
            })}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
