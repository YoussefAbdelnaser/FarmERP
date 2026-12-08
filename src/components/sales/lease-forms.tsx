"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, todayText, useAction } from "@/components/forms/form-kit";
import { billRentAction, leaseAction } from "@/app/actions/sales";

export function LeaseForm({ customers }: { customers: { id: string; name: string }[] }) {
  const t = useTranslations("lease");
  const router = useRouter();
  const [v, setV] = React.useState({ tenantId: "", newTenantName: "", feddans: "110", startDate: "", endDate: "", rentAmount: "2000000", frequency: "ANNUAL" as const as "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "ANNUAL", notes: "" });
  const { pending, result, run } = useAction(leaseAction);
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ tenantId: v.tenantId || undefined, newTenantName: v.tenantId ? undefined : v.newTenantName, feddans: v.feddans, startDate: v.startDate, endDate: v.endDate, rentAmount: v.rentAmount, frequency: v.frequency, notes: v.notes || undefined });
      if (r.ok) router.refresh();
    }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("tenant")} htmlFor="lt">
          <Select id="lt" value={v.tenantId} onChange={(e) => set({ tenantId: e.target.value })}>
            <option value="">{t("newTenant")}</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        {!v.tenantId && <Field label={t("tenantName")} htmlFor="ltn"><Input id="ltn" value={v.newTenantName} onChange={(e) => set({ newTenantName: e.target.value })} required /></Field>}
        <Field label={t("feddans")} htmlFor="lf"><Input id="lf" dir="ltr" inputMode="decimal" value={v.feddans} onChange={(e) => set({ feddans: e.target.value })} required /></Field>
        <Field label={t("start")} htmlFor="ls" hint="DD/MM/YYYY"><Input id="ls" dir="ltr" value={v.startDate} onChange={(e) => set({ startDate: e.target.value })} required /></Field>
        <Field label={t("end")} htmlFor="le" hint="DD/MM/YYYY"><Input id="le" dir="ltr" value={v.endDate} onChange={(e) => set({ endDate: e.target.value })} required /></Field>
        <Field label={t("rent")} htmlFor="lr"><Input id="lr" dir="ltr" inputMode="decimal" value={v.rentAmount} onChange={(e) => set({ rentAmount: e.target.value })} required /></Field>
        <Field label={t("frequency")} htmlFor="lq">
          <Select id="lq" value={v.frequency} onChange={(e) => set({ frequency: e.target.value as typeof v.frequency })}>
            {(["ANNUAL", "SEMI_ANNUAL", "QUARTERLY", "MONTHLY"] as const).map((f) => <option key={f} value={f}>{t(f)}</option>)}
          </Select>
        </Field>
      </div>
      <div><Button type="submit" disabled={pending}>{t("save")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}

export function BillRentForm({ leaseId, rent, cashAccounts }: { leaseId: string; rent: string; cashAccounts: { id: string; name: string }[] }) {
  const t = useTranslations("lease");
  const router = useRouter();
  const [v, setV] = React.useState({ date: todayText(), period: String(new Date().getFullYear()), amount: rent, acc: "", recv: "" });
  const { pending, result, run } = useAction(billRentAction);
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  return (
    <form className="flex flex-col gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ leaseId, date: v.date, periodLabel: v.period, amount: v.amount, receipt: v.acc && v.recv ? { cashAccountId: v.acc, amount: v.recv } : undefined });
      if (r.ok) router.refresh();
    }}>
      <div className="flex flex-wrap items-end gap-2">
        <Field label={t("period")} htmlFor={`bp${leaseId}`}><Input id={`bp${leaseId}`} className="w-32" value={v.period} onChange={(e) => set({ period: e.target.value })} required /></Field>
        <Field label={t("billDate")} htmlFor={`bd${leaseId}`}><Input id={`bd${leaseId}`} dir="ltr" className="w-32" value={v.date} onChange={(e) => set({ date: e.target.value })} required /></Field>
        <Field label={t("amount")} htmlFor={`ba${leaseId}`}><Input id={`ba${leaseId}`} dir="ltr" inputMode="decimal" className="w-36" value={v.amount} onChange={(e) => set({ amount: e.target.value })} required /></Field>
        <Field label={t("receivedInto")} htmlFor={`bacc${leaseId}`}>
          <Select id={`bacc${leaseId}`} value={v.acc} onChange={(e) => set({ acc: e.target.value, recv: e.target.value ? v.amount : "" })} className="w-40">
            <option value="">{t("notYet")}</option>
            {cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        {v.acc && <Field label={t("received")} htmlFor={`br${leaseId}`}><Input id={`br${leaseId}`} dir="ltr" inputMode="decimal" className="w-36" value={v.recv} onChange={(e) => set({ recv: e.target.value })} /></Field>}
        <Button type="submit" disabled={pending}>{t("bill")}</Button>
      </div>
      <FormResult result={result} success={result?.ok ? t("billed", { number: String(result.data ?? "") }) : undefined} />
    </form>
  );
}
