"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, newKey, useAction } from "@/components/forms/form-kit";
import { transferAction } from "@/app/actions/livestock";

export function TransferForm({ animals, groups, defaultDate }: {
  animals: { id: string; tag: string; groupId: string | null; speciesId: string; currentWeight: string | null }[];
  groups: { id: string; code: string; name: string; speciesId: string }[];
  defaultDate: string;
}) {
  const t = useTranslations("transfer");
  const router = useRouter();
  const [from, setFrom] = React.useState(groups[0]?.id ?? "");
  const [to, setTo] = React.useState("");
  const [date, setDate] = React.useState(defaultDate);
  const [reason, setReason] = React.useState("");
  const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(transferAction);
  const list = animals.filter((a) => a.groupId === from);
  const fromGroup = groups.find((g) => g.id === from);
  const targets = groups.filter((g) => g.id !== from && g.speciesId === fromGroup?.speciesId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run({ animalIds: [...sel], toGroupId: to, date, reason, idempotencyKey: key });
    if (r.ok) { setSel(new Set()); setKey(newKey()); router.refresh(); }
  };
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("from")} htmlFor="tf">
          <Select id="tf" value={from} onChange={(e) => { setFrom(e.target.value); setSel(new Set()); setTo(""); }}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("to")} htmlFor="tt" hint={t("sameSpecies")}>
          <Select id="tt" value={to} onChange={(e) => setTo(e.target.value)} required>
            <option value="" disabled>—</option>
            {targets.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("date")} htmlFor="td" hint="DD/MM/YYYY"><Input id="td" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("reason")} htmlFor="tr"><Input id="tr" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={2} /></Field>
      </Card>
      <Card className="p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-medium">{t("pick", { n: sel.size })}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSel(sel.size === list.length ? new Set() : new Set(list.map((a) => a.id)))}>{t("all")}</Button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {list.map((a) => (
            <label key={a.id} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm has-checked:border-primary has-checked:bg-accent">
              <input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} />
              <span dir="ltr" className="font-medium">{a.tag}</span>
              {a.currentWeight && <span className="ms-auto text-xs text-muted-foreground" dir="ltr">{Math.round(Number(a.currentWeight))} kg</span>}
            </label>
          ))}
          {!list.length && <p className="col-span-full text-sm text-muted-foreground">{t("none")}</p>}
        </div>
      </Card>
      <p className="text-xs text-muted-foreground">{t("costNote")}</p>
      <div><Button type="submit" disabled={pending || !sel.size || !to}>{t("save")}</Button></div>
      <FormResult result={result} success={t("done")} />
    </form>
  );
}
