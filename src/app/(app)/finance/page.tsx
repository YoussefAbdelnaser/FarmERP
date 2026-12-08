import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftRight, BookOpen, HandCoins, Receipt, Wallet } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { moneyAccounts } from "@/modules/finance/queries";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("finance") };
}

export default async function FinancePage() {
  const user = await requirePermission("finance.view");
  const [t, tn, locale, accounts, expenses, payments] = await Promise.all([
    getTranslations("finance"), getTranslations("nav"), getLocale(), moneyAccounts(),
    prisma.expense.findMany({ include: { category: true, cashAccount: true, supplier: true, costCenter: true }, orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }], take: 50 }),
    prisma.payment.findMany({ include: { customer: true, supplier: true, cashAccount: true }, orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }], take: 50 }),
  ]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const manage = can(user, "finance.manage");
  const nm = (r: { name: string; nameAr: string | null }) => (locale === "ar" && r.nameAr ? r.nameAr : r.name);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={tn("finance")} actions={<>
        {manage && <Link href="/finance/expenses/new" className={buttonVariants()}><Receipt />{t("newExpense")}</Link>}
        {manage && <Link href="/finance/payments/new?direction=OUT" className={buttonVariants({ variant: "outline" })}><HandCoins />{t("paySupplier")}</Link>}
        {manage && <Link href="/finance/payments/new?direction=IN" className={buttonVariants({ variant: "outline" })}><Wallet />{t("receive")}</Link>}
        {manage && <Link href="/finance/money" className={buttonVariants({ variant: "outline" })}><ArrowLeftRight />{t("moveMoney")}</Link>}
        <Link href="/finance/accounts" className={buttonVariants({ variant: "outline" })}><BookOpen />{t("chart")}</Link>
      </>} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {accounts.map((a) => (
          <Link key={a.id} href={`/finance/money/${a.id}`} className="rounded-md border bg-card p-4 hover:bg-muted/40">
            <p className="text-xs text-muted-foreground">{t(`kind_${a.kind}`)}</p>
            <p className="font-medium">{a.name}</p>
            <p className={`mt-1 text-xl font-semibold tabular-nums ${a.balance.isNeg() ? "text-destructive" : ""}`} dir="ltr" style={{ unicodeBidi: "plaintext" }}>{m(a.balance)}</p>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>{t("recentPayments")}</CardTitle></CardHeader>
        {payments.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("number")}</TH><TH>{t("party")}</TH><TH>{t("account")}</TH><TH className="text-end">{t("in")}</TH><TH className="text-end">{t("out")}</TH></tr></THead>
            <TBody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <TD className="tabular-nums" dir="ltr">{formatDate(p.paymentDate)}</TD>
                  <TD className="tabular-nums text-muted-foreground" dir="ltr">{p.number}</TD>
                  <TD>{p.customer ? <Link className="hover:underline" href={`/sales/customers/${p.customerId}`}>{p.customer.name}</Link> : p.supplier ? <Link className="hover:underline" href={`/purchasing/suppliers/${p.supplierId}`}>{p.supplier.name}</Link> : ""}</TD>
                  <TD>{p.cashAccount.name}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{p.direction === "IN" ? m(p.amount) : ""}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{p.direction === "OUT" ? m(p.amount) : ""}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noPayments")}</EmptyState>}
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("recentExpenses")}</CardTitle></CardHeader>
        {expenses.length ? (
          <Table>
            <THead><tr><TH>{t("date")}</TH><TH>{t("number")}</TH><TH>{t("category")}</TH><TH>{t("description")}</TH><TH>{t("paidHow")}</TH><TH className="text-end">{t("amount")}</TH></tr></THead>
            <TBody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <TD className="tabular-nums" dir="ltr">{formatDate(e.expenseDate)}</TD>
                  <TD className="tabular-nums text-muted-foreground" dir="ltr">{e.number}</TD>
                  <TD>{nm(e.category)}{e.costCenter && <span className="text-muted-foreground"> · {e.costCenter.code}</span>}</TD>
                  <TD>{e.description}</TD>
                  <TD className="text-muted-foreground">{e.cashAccount?.name ?? (e.supplier ? t("owedTo", { name: e.supplier.name }) : "")}</TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(e.amount)}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noExpenses")}</EmptyState>}
      </Card>
    </div>
  );
}
