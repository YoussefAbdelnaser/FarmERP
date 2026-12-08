"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, newKey, nm, todayText, useAction } from "@/components/forms/form-kit";
import { expenseAction, moneyMoveAction } from "@/app/actions/finance";

type Cash = { id: string; name: string };

export function ExpenseForm({ categories, cashAccounts, suppliers, groups }: {
  categories: { id: string; key: string; name: string; nameAr: string | null; capitalised: boolean }[];
  cashAccounts: Cash[]; suppliers: { id: string; name: string }[]; groups: { id: string; code: string; name: string }[];
}) {
  const t = useTranslations("expense");
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = React.useState({ date: todayText(), categoryId: categories.find((c) => c.key === "machinery")?.id ?? categories[0]?.id ?? "", description: "", amount: "", pay: cashAccounts[0]?.id ?? "", supplierId: suppliers[0]?.id ?? "", groupId: "", recipientName: "" });
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(expenseAction);
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));
  const cat = categories.find((c) => c.id === v.categoryId);
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const credit = v.pay === "credit";
      const r = await run({ date: v.date, categoryId: v.categoryId, description: v.description, amount: v.amount, idempotencyKey: key,
        cashAccountId: credit ? undefined : v.pay, supplierId: credit ? v.supplierId : undefined, groupId: v.groupId || undefined, recipientName: v.recipientName || undefined });
      if (r.ok) { setKey(newKey()); set({ description: "", amount: "", recipientName: "" }); router.refresh(); }
    }}>
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t("category")} htmlFor="ec">
          <Select id="ec" value={v.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{nm(c, locale)}</option>)}
          </Select>
        </Field>
        <Field label={t("description")} htmlFor="ed"><Input id="ed" value={v.description} onChange={(e) => set({ description: e.target.value })} required minLength={2} /></Field>
        <Field label={t("amount")} htmlFor="ea"><Input id="ea" dir="ltr" inputMode="decimal" value={v.amount} onChange={(e) => set({ amount: e.target.value })} required /></Field>
        <Field label={t("date")} htmlFor="edt" hint="DD/MM/YYYY"><Input id="edt" dir="ltr" value={v.date} onChange={(e) => set({ date: e.target.value })} required /></Field>
        <Field label={t("paidFrom")} htmlFor="ep">
          <Select id="ep" value={v.pay} onChange={(e) => set({ pay: e.target.value })}>
            {cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            {suppliers.length > 0 && <option value="credit">{t("onCredit")}</option>}
          </Select>
        </Field>
        {v.pay === "credit" ? (
          <Field label={t("supplier")} htmlFor="es">
            <Select id="es" value={v.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        ) : (
          <Field label={t("paidTo")} htmlFor="er"><Input id="er" value={v.recipientName} onChange={(e) => set({ recipientName: e.target.value })} /></Field>
        )}
        <Field label={t("chargeTo")} htmlFor="eg" hint={t(cat?.capitalised || v.groupId ? "groupHint" : "generalHint")}>
          <Select id="eg" value={v.groupId} onChange={(e) => set({ groupId: e.target.value })}>
            <option value="">{t("generalFarm")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
      </Card>
      <div><Button type="submit" disabled={pending}>{t("save")}</Button></div>
      <FormResult result={result} success={result?.ok ? t("saved", { number: String(result.data ?? "") }) : undefined} />
    </form>
  );
}

export function MoneyMoveForm({ cashAccounts, defaultKind }: { cashAccounts: Cash[]; defaultKind?: "TRANSFER" | "OPENING" | "CAPITAL" | "DRAWING" }) {
  const t = useTranslations("money");
  const router = useRouter();
  const [kind, setKind] = React.useState<"TRANSFER" | "OPENING" | "CAPITAL" | "DRAWING">(defaultKind ?? "TRANSFER");
  const [from, setFrom] = React.useState(cashAccounts[1]?.id ?? cashAccounts[0]?.id ?? "");
  const [to, setTo] = React.useState(cashAccounts[0]?.id ?? "");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(kind === "OPENING" ? "01/10/2026" : todayText());
  const [reference, setReference] = React.useState("");
  const { pending, result, run } = useAction(moneyMoveAction);
  const needFrom = kind === "TRANSFER" || kind === "DRAWING";
  const needTo = kind !== "DRAWING";
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ kind, date, amount, fromAccountId: needFrom ? from : undefined, toAccountId: needTo ? to : undefined, reference: reference || undefined });
      if (r.ok) { setAmount(""); setReference(""); router.refresh(); }
    }}>
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t("kind")} htmlFor="mk">
          <Select id="mk" value={kind} onChange={(e) => { const k = e.target.value as typeof kind; setKind(k); if (k === "OPENING") setDate("01/10/2026"); }}>
            <option value="TRANSFER">{t("TRANSFER")}</option><option value="OPENING">{t("OPENING")}</option>
            <option value="CAPITAL">{t("CAPITAL")}</option><option value="DRAWING">{t("DRAWING")}</option>
          </Select>
        </Field>
        {needFrom && <Field label={t("from")} htmlFor="mf"><Select id="mf" value={from} onChange={(e) => setFrom(e.target.value)}>{cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        {needTo && <Field label={t("to")} htmlFor="mt"><Select id="mt" value={to} onChange={(e) => setTo(e.target.value)}>{cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        <Field label={t("amount")} htmlFor="ma"><Input id="ma" dir="ltr" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required /></Field>
        <Field label={t("date")} htmlFor="md" hint="DD/MM/YYYY"><Input id="md" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("reference")} htmlFor="mr"><Input id="mr" value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </Card>
      <p className="text-xs text-muted-foreground">{t(`hint_${kind}`)}</p>
      <div><Button type="submit" disabled={pending}>{t("save")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}
