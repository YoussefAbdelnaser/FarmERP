import { getLocale, getTranslations } from "next-intl/server";
import { formatDate } from "@/core/dates";
import { formatMoney } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { EmptyState } from "@/components/layout/page-header";
import type { StatementRow } from "@/modules/finance/queries";

/** Party statement: charges, payments and running balance. */
export async function PartyStatement({ rows, kind }: { rows: StatementRow[]; kind: "supplier" | "customer" }) {
  const [t, locale] = await Promise.all([getTranslations("statement"), getLocale()]);
  if (!rows.length) return <EmptyState>{t("empty")}</EmptyState>;
  const charge = (r: StatementRow) => (kind === "supplier" ? r.credit : r.debit);
  const paid = (r: StatementRow) => (kind === "supplier" ? r.debit : r.credit);
  return (
    <Table>
      <THead><tr><TH>{t("date")}</TH><TH>{t("entry")}</TH><TH>{t("description")}</TH><TH className="text-end">{t(kind === "supplier" ? "billed" : "charged")}</TH><TH className="text-end">{t(kind === "supplier" ? "paid" : "received")}</TH><TH className="text-end">{t("balance")}</TH><TH /></tr></THead>
      <TBody>
        {rows.map((r) => (
          <tr key={r.id}>
            <TD className="tabular-nums" dir="ltr">{formatDate(r.date)}</TD>
            <TD className="tabular-nums text-muted-foreground" dir="ltr">{r.number}</TD>
            <TD>{r.description}</TD>
            <TD className="text-end tabular-nums" dir="ltr">{charge(r).gt(0) ? formatMoney(charge(r), locale) : ""}</TD>
            <TD className="text-end tabular-nums" dir="ltr">{paid(r).gt(0) ? formatMoney(paid(r), locale) : ""}</TD>
            <TD className="text-end font-medium tabular-nums" dir="ltr">{formatMoney(r.balance, locale)}</TD>
            <TD>{!r.verified && <Badge variant="estimated">{t("unverified")}</Badge>}</TD>
          </tr>
        ))}
      </TBody>
    </Table>
  );
}
