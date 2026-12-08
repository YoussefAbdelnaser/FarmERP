"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, newKey, todayText, useAction } from "@/components/forms/form-kit";
import { paymentAction } from "@/app/actions/sales";
import { formatMoney } from "@/lib/format";

export interface PaymentOptions {
  direction: "IN" | "OUT";
  parties: { id: string; name: string; balance: string }[];
  cashAccounts: { id: string; name: string; balance: string }[];
  docs: { id: string; number: string; date: string; total: string; open: string; partyId: string }[];
  partyId?: string;
}

export function PaymentForm({ opts }: { opts: PaymentOptions }) {
  const t = useTranslations("payment");
  const locale = useLocale();
  const router = useRouter();
  const IN = opts.direction === "IN";
  const [partyId, setPartyId] = React.useState(opts.partyId ?? opts.parties[0]?.id ?? "");
  const [cash, setCash] = React.useState(opts.cashAccounts[0]?.id ?? "");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(todayText());
  const [reference, setReference] = React.useState("");
  const [alloc, setAlloc] = React.useState<Record<string, string>>({});
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(paymentAction);
  const docs = opts.docs.filter((x) => x.partyId === partyId);
  const party = opts.parties.find((p) => p.id === partyId);
  const allocated = docs.reduce((s, x) => s + Number(alloc[x.id] || 0), 0);

  const autoMatch = (amt: string) => {
    let left = Number(amt || 0);
    const next: Record<string, string> = {};
    for (const x of docs) {
      if (left <= 0) break;
      const take = Math.min(left, Number(x.open));
      next[x.id] = take.toFixed(2);
      left = Math.round((left - take) * 100) / 100;
    }
    setAlloc(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocations = docs.filter((x) => Number(alloc[x.id] || 0) > 0).map((x) => (IN ? { saleId: x.id, amount: alloc[x.id] } : { purchaseId: x.id, amount: alloc[x.id] }));
    const r = await run({
      direction: opts.direction, customerId: IN ? partyId : undefined, supplierId: IN ? undefined : partyId,
      cashAccountId: cash, amount: amount.trim(), date, reference: reference.trim() || undefined, allocations, idempotencyKey: key,
    });
    if (r.ok) { setKey(newKey()); setAmount(""); setAlloc({}); setReference(""); router.refresh(); }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t(IN ? "customer" : "supplier")} htmlFor="pp" hint={party ? t(IN ? "theyOwe" : "weOwe", { amount: formatMoney(party.balance, locale) }) : undefined}>
          <Select id="pp" value={partyId} onChange={(e) => { setPartyId(e.target.value); setAlloc({}); }}>
            {opts.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <Field label={t(IN ? "into" : "from")} htmlFor="pc">
          <Select id="pc" value={cash} onChange={(e) => setCash(e.target.value)}>
            {opts.cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name} ({formatMoney(c.balance, locale, 0)})</option>)}
          </Select>
        </Field>
        <Field label={t("amount")} htmlFor="pa">
          <Input id="pa" dir="ltr" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); autoMatch(e.target.value); }} required />
        </Field>
        <Field label={t("date")} htmlFor="pd" hint="DD/MM/YYYY"><Input id="pd" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("reference")} htmlFor="pr" hint={t("referenceHint")}><Input id="pr" dir="ltr" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </Card>
      <Card>
        <div className="border-b px-4 py-3 text-sm font-semibold">{t(IN ? "openSales" : "openPurchases")}</div>
        {docs.length ? (
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-muted-foreground">
              <tr><th className="px-3 py-2 text-start font-medium">{t("number")}</th><th className="px-3 py-2 text-start font-medium">{t("date")}</th><th className="px-3 py-2 text-end font-medium">{t("total")}</th><th className="px-3 py-2 text-end font-medium">{t("stillDue")}</th><th className="px-3 py-2 text-start font-medium">{t("applyNow")}</th></tr>
            </thead>
            <tbody className="divide-y">
              {docs.map((x) => (
                <tr key={x.id}>
                  <td className="px-3 py-1.5 tabular-nums" dir="ltr">{x.number}</td>
                  <td className="px-3 py-1.5 tabular-nums" dir="ltr">{x.date}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{formatMoney(x.total, locale)}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{formatMoney(x.open, locale)}</td>
                  <td className="px-3 py-1.5"><Input aria-label={`${t("applyNow")} ${x.number}`} dir="ltr" inputMode="decimal" className="w-32" value={alloc[x.id] ?? ""} onChange={(e) => setAlloc({ ...alloc, [x.id]: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="p-4 text-sm text-muted-foreground">{t("noOpen")}</p>}
        <p className="border-t px-4 py-2 text-xs text-muted-foreground" dir="auto">
          {t("matched", { matched: formatMoney(allocated, locale), left: formatMoney(Math.max(0, Number(amount || 0) - allocated), locale) })}
        </p>
      </Card>
      <div><Button type="submit" disabled={pending || !partyId || !cash}>{t(IN ? "saveIn" : "saveOut")}</Button></div>
      <FormResult result={result} success={result?.ok ? t("saved", { number: String(result.data ?? "") }) : undefined} />
    </form>
  );
}
