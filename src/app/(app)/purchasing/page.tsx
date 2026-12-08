import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { HandCoins, PawPrint, PackagePlus } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { supplierBalance } from "@/core/ledger/balances";
import { formatDate } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { buttonVariants } from "@/components/ui/button";
import { VerifyPurchaseButton } from "@/components/forms/verify-button";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("purchasing") };
}

/** Purchases so far (the full purchasing module with returns and supplier statements comes in Phase 3). */
export default async function Page() {
  const user = await requirePermission("purchasing.view");
  const [t, tn, locale, purchases, suppliers] = await Promise.all([
    getTranslations("purchasing"), getTranslations("nav"), getLocale(),
    prisma.purchase.findMany({ include: { supplier: true, lines: { select: { kind: true } }, allocations: { select: { amount: true } } }, orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }], take: 200 }),
    prisma.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
  ]);
  const showMoney = can(user, "finance.view_amounts");
  const m = (v: Parameters<typeof formatMoney>[0]) => (showMoney ? formatMoney(v, locale) : "•••");
  const balances = await Promise.all(suppliers.map(async (s) => ({ s, bal: await supplierBalance(prisma, s.id, { includeUnverified: true }) })));
  const canVerify = can(user, "data.verify");
  const canPay = can(user, "finance.manage");
  const unverified = purchases.filter((p) => p.verification === "UNVERIFIED").length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={tn("purchasing")} actions={can(user, "purchasing.manage") && (
        <>
          <Link href="/livestock/purchase" className={buttonVariants()}><PawPrint />{t("buyAnimals")}</Link>
          <Link href="/inventory/receive" className={buttonVariants({ variant: "outline" })}><PackagePlus />{t("buyStock")}</Link>
          {canPay && <Link href="/finance/payments/new?direction=OUT" className={buttonVariants({ variant: "outline" })}><HandCoins />{t("paySupplier")}</Link>}
        </>
      )} />
      {unverified > 0 && <p className="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-sm">{t("verifyIntro", { count: unverified })}</p>}
      <Card>
        <CardHeader><CardTitle>{t("purchases")}</CardTitle></CardHeader>
        {purchases.length ? (
          <Table>
            <THead><tr><TH>{t("number")}</TH><TH>{t("date")}</TH><TH>{t("supplier")}</TH><TH>{t("kind")}</TH><TH className="text-end">{t("total")}</TH><TH className="text-end">{t("paid")}</TH><TH /></tr></THead>
            <TBody>
              {purchases.map((p) => {
                const paid = p.allocations.reduce((a, x) => a + Number(x.amount), 0);
                const kinds = [...new Set(p.lines.map((l) => l.kind))];
                return (
                  <tr key={p.id}>
                    <TD className="font-medium tabular-nums" dir="ltr">{p.number}</TD>
                    <TD className="tabular-nums" dir="ltr">{formatDate(p.purchaseDate)}</TD>
                    <TD><Link href={`/purchasing/suppliers/${p.supplierId}`} className="hover:underline">{p.supplier.name}</Link>{p.supplierInvoiceNo && <span className="text-muted-foreground"> · {p.supplierInvoiceNo}</span>}</TD>
                    <TD>{kinds.map((k) => <Badge key={k} className="me-1">{t(`kind_${k}`)}</Badge>)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{m(p.total)}</TD>
                    <TD className="text-end tabular-nums" dir="ltr">{m(paid)}</TD>
                    <TD className="text-end">
                      {p.verification === "UNVERIFIED"
                        ? (canVerify ? <VerifyPurchaseButton id={p.id} /> : <Badge variant="estimated">{t("unverified")}</Badge>)
                        : <Badge variant="actual">{t("verified")}</Badge>}
                    </TD>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        ) : <EmptyState>{t("none")}</EmptyState>}
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("suppliers")}</CardTitle></CardHeader>
        {balances.length ? (
          <Table>
            <THead><tr><TH>{t("supplier")}</TH><TH className="text-end">{t("owed")}</TH>{canPay && <TH />}</tr></THead>
            <TBody>
              {balances.map(({ s, bal }) => (
                <tr key={s.id}>
                  <TD><Link href={`/purchasing/suppliers/${s.id}`} className="font-medium hover:underline">{s.name}</Link></TD>
                  <TD className="text-end tabular-nums" dir="ltr">{m(bal)}</TD>
                  {canPay && (
                    <TD className="w-24 text-end">
                      {bal.gt(0) && <Link href={`/finance/payments/new?direction=OUT&party=${s.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>{t("pay")}</Link>}
                    </TD>
                  )}
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <EmptyState>{t("noSuppliers")}</EmptyState>}
      </Card>
    </div>
  );
}
