"use client";

import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "./form-kit";
import type { FormOptions } from "@/modules/inventory/queries";

export interface HeaderState {
  supplierId: string; newSupplierName: string; purchaseDate: string; supplierInvoiceNo: string;
  additionalCosts: string; discount: string; historical: boolean; payAccountId: string; payAmount: string; notes: string;
}

export const emptyHeader = (date: string): HeaderState => ({
  supplierId: "", newSupplierName: "", purchaseDate: date, supplierInvoiceNo: "", additionalCosts: "", discount: "",
  historical: false, payAccountId: "", payAmount: "", notes: "",
});

/** Supplier, date, invoice, extra costs and an optional payment: shared by livestock and stock purchases. */
export function PurchaseHeader({ v, set, opts }: { v: HeaderState; set: (p: Partial<HeaderState>) => void; opts: FormOptions }) {
  const t = useTranslations("purchase");
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t("supplier")} htmlFor="supplier">
        <Select id="supplier" value={v.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
          <option value="">{t("newSupplier")}</option>
          {opts.suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      {!v.supplierId && (
        <Field label={t("newSupplierName")} htmlFor="newSupplierName">
          <Input id="newSupplierName" value={v.newSupplierName} onChange={(e) => set({ newSupplierName: e.target.value })} required />
        </Field>
      )}
      <Field label={t("date")} htmlFor="purchaseDate" hint="DD/MM/YYYY">
        <Input id="purchaseDate" dir="ltr" value={v.purchaseDate} onChange={(e) => set({ purchaseDate: e.target.value })} required />
      </Field>
      <Field label={t("invoiceNo")} htmlFor="inv">
        <Input id="inv" dir="ltr" value={v.supplierInvoiceNo} onChange={(e) => set({ supplierInvoiceNo: e.target.value })} />
      </Field>
      <Field label={t("additionalCosts")} htmlFor="addc" hint={t("additionalCostsHint")}>
        <Input id="addc" dir="ltr" inputMode="decimal" value={v.additionalCosts} onChange={(e) => set({ additionalCosts: e.target.value })} />
      </Field>
      <Field label={t("discount")} htmlFor="disc">
        <Input id="disc" dir="ltr" inputMode="decimal" value={v.discount} onChange={(e) => set({ discount: e.target.value })} />
      </Field>
      <Field label={t("paidNow")} htmlFor="payacc" hint={t("paidNowHint")}>
        <div className="flex gap-2">
          <Select id="payacc" value={v.payAccountId} onChange={(e) => set({ payAccountId: e.target.value })} className="w-40">
            <option value="">{t("onCredit")}</option>
            {opts.cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {v.payAccountId && <Input aria-label={t("amountPaid")} dir="ltr" inputMode="decimal" value={v.payAmount} onChange={(e) => set({ payAmount: e.target.value })} placeholder="0.00" />}
        </div>
      </Field>
      <Field label={t("notes")} htmlFor="notes" className="sm:col-span-2">
        <Input id="notes" value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
      <label className="flex items-start gap-2 text-sm sm:col-span-2 lg:col-span-3">
        <input type="checkbox" className="mt-0.5 size-4" checked={v.historical} onChange={(e) => set({ historical: e.target.checked })} />
        <span>
          <span className="font-medium">{t("historical")}</span>
          <span className="block text-xs text-muted-foreground">{t("historicalHint")}</span>
        </span>
      </label>
    </div>
  );
}

/** Header fields in the shape the purchase service expects (empty strings dropped). */
export function headerPayload(v: HeaderState) {
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return {
    supplierId: opt(v.supplierId), newSupplierName: v.supplierId ? undefined : opt(v.newSupplierName),
    purchaseDate: v.purchaseDate.trim(), supplierInvoiceNo: opt(v.supplierInvoiceNo),
    additionalCosts: opt(v.additionalCosts) ?? "0", discount: opt(v.discount) ?? "0", historical: v.historical, notes: opt(v.notes),
    payment: v.payAccountId && opt(v.payAmount) ? { cashAccountId: v.payAccountId, amount: v.payAmount.trim() } : undefined,
  };
}
