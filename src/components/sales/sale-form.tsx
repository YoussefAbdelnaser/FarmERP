"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, newKey, nm, todayText, useAction } from "@/components/forms/form-kit";
import { saleAction } from "@/app/actions/sales";
import { formatMoney, formatNumber } from "@/lib/format";

export interface SaleOptions {
  customers: { id: string; name: string }[];
  cashAccounts: { id: string; name: string }[];
  animals: { id: string; tag: string; groupId: string | null; groupCode: string | null; weight: string | null; cost: string | null; verified: boolean }[];
  groups: { id: string; code: string; name: string }[];
  items: { id: string; name: string; nameAr: string | null; unit: string; stock: string; avgCost: string }[];
}
interface ALine { key: string; animalId: string; weightKg: string; pricePerKg: string; price: string }
interface SLine { key: string; itemId: string; quantity: string; unitPrice: string; revenue: "CROP" | "FRUIT" | "OTHER" }
interface OLine { key: string; kind: "CROP" | "FRUIT" | "OTHER"; description: string; quantity: string; unitPrice: string }

export function SaleForm({ opts, showCost }: { opts: SaleOptions; showCost: boolean }) {
  const t = useTranslations("sale");
  const tu = useTranslations("units");
  const locale = useLocale();
  const router = useRouter();
  const [customerId, setCustomerId] = React.useState(opts.customers[0]?.id ?? "");
  const [newCustomer, setNewCustomer] = React.useState("");
  const [date, setDate] = React.useState(todayText());
  const [discount, setDiscount] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [recvAcc, setRecvAcc] = React.useState("");
  const [recvAmt, setRecvAmt] = React.useState("");
  const [mode, setMode] = React.useState<"perKg" | "perHead">("perKg");
  const [groupFilter, setGroupFilter] = React.useState("");
  const [bulkPerKg, setBulkPerKg] = React.useState("");
  const [animals, setAnimals] = React.useState<ALine[]>([]);
  const [stock, setStock] = React.useState<SLine[]>([]);
  const [other, setOther] = React.useState<OLine[]>([]);
  const [key] = React.useState(newKey);
  const { pending, result, run } = useAction(saleAction);

  const chosen = new Set(animals.map((a) => a.animalId));
  const picker = opts.animals.filter((a) => a.verified && !chosen.has(a.id) && (!groupFilter || a.groupId === groupFilter));
  const aTotal = (a: ALine) => (mode === "perKg" ? Number(a.weightKg || 0) * Number(a.pricePerKg || 0) : Number(a.price || 0));
  const subtotal = animals.reduce((s, a) => s + aTotal(a), 0) + stock.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0)
    + other.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0), 0);
  const total = subtotal - Number(discount || 0);
  const addAnimal = (id: string) => {
    const a = opts.animals.find((x) => x.id === id);
    if (a) setAnimals((ls) => [...ls, { key: newKey(), animalId: id, weightKg: a.weight ? String(Math.round(Number(a.weight))) : "", pricePerKg: bulkPerKg, price: "" }]);
  };
  const updA = (k: string, p: Partial<ALine>) => setAnimals((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const updS = (k: string, p: Partial<SLine>) => setStock((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const updO = (k: string, p: Partial<OLine>) => setOther((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run({
      customerId: customerId || undefined, newCustomerName: customerId ? undefined : opt(newCustomer), saleDate: date,
      discount: opt(discount) ?? "0", notes: opt(notes), idempotencyKey: key,
      receipt: recvAcc && opt(recvAmt) ? { cashAccountId: recvAcc, amount: recvAmt.trim() } : undefined,
      lines: [
        ...animals.map((a) => ({ kind: "LIVESTOCK" as const, animalId: a.animalId, weightKg: opt(a.weightKg), pricePerKg: mode === "perKg" ? opt(a.pricePerKg) : undefined, price: mode === "perHead" ? opt(a.price) : undefined })),
        ...stock.filter((l) => l.itemId && l.quantity.trim()).map((l) => ({ kind: "INVENTORY" as const, itemId: l.itemId, quantity: l.quantity.trim(), unitPrice: l.unitPrice.trim() || "0", revenue: l.revenue })),
        ...other.filter((l) => l.description.trim()).map((l) => ({ kind: l.kind, description: l.description.trim(), quantity: l.quantity.trim() || "1", unitPrice: l.unitPrice.trim() || "0" })),
      ],
    });
    if (r.ok) router.push("/sales");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t("customer")} htmlFor="sc">
          <Select id="sc" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">{t("newCustomer")}</option>
            {opts.customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        {!customerId && <Field label={t("newCustomerName")} htmlFor="snc"><Input id="snc" value={newCustomer} onChange={(e) => setNewCustomer(e.target.value)} required /></Field>}
        <Field label={t("date")} htmlFor="sd" hint="DD/MM/YYYY"><Input id="sd" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("receivedNow")} htmlFor="sra" hint={t("receivedNowHint")}>
          <div className="flex gap-2">
            <Select id="sra" value={recvAcc} onChange={(e) => setRecvAcc(e.target.value)} className="w-40">
              <option value="">{t("onCredit")}</option>
              {opts.cashAccounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            {recvAcc && <Input aria-label={t("amountReceived")} dir="ltr" inputMode="decimal" value={recvAmt} onChange={(e) => setRecvAmt(e.target.value)} placeholder={total ? String(total) : "0.00"} />}
          </div>
        </Field>
        <Field label={t("discount")} htmlFor="sdisc"><Input id="sdisc" dir="ltr" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
        <Field label={t("notes")} htmlFor="sn"><Input id="sn" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold">{t("animals")} ({animals.length})</h2>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "perKg"} onChange={() => setMode("perKg")} />{t("byWeight")}</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === "perHead"} onChange={() => setMode("perHead")} />{t("perHead")}</label>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2 rounded-md bg-muted/40 p-3">
          <Field label={t("group")} htmlFor="sgf">
            <Select id="sgf" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="w-48">
              <option value="">{t("allGroups")}</option>
              {opts.groups.map((g) => <option key={g.id} value={g.id}>{g.code}</option>)}
            </Select>
          </Field>
          {mode === "perKg" && <Field label={t("pricePerKgAll")} htmlFor="sbk"><Input id="sbk" dir="ltr" inputMode="decimal" className="w-28" value={bulkPerKg} onChange={(e) => { setBulkPerKg(e.target.value); setAnimals((ls) => ls.map((l) => ({ ...l, pricePerKg: e.target.value }))); }} /></Field>}
          <Field label={t("addAnimal")} htmlFor="spick">
            <Select id="spick" value="" onChange={(e) => addAnimal(e.target.value)} className="w-48">
              <option value="">—</option>
              {picker.map((a) => <option key={a.id} value={a.id}>{a.tag} · {a.groupCode}</option>)}
            </Select>
          </Field>
          <Button type="button" variant="outline" onClick={() => picker.forEach((a) => addAnimal(a.id))} disabled={!picker.length}><Plus />{t("addAll")}</Button>
        </div>
        {opts.animals.some((a) => !a.verified) && <p className="text-xs text-muted-foreground">{t("unverifiedHidden")}</p>}
        {animals.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="p-1 text-start font-medium">{t("tag")}</th>
                  <th className="p-1 text-start font-medium">{t("saleWeight")}</th>
                  {mode === "perKg" ? <th className="p-1 text-start font-medium">{t("pricePerKg")}</th> : <th className="p-1 text-start font-medium">{t("price")}</th>}
                  <th className="p-1 text-end font-medium">{t("amount")}</th>
                  {showCost && <th className="p-1 text-end font-medium">{t("costSoFar")}</th>}
                  {showCost && <th className="p-1 text-end font-medium">{t("margin")}</th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {animals.map((l) => {
                  const a = opts.animals.find((x) => x.id === l.animalId)!;
                  const amt = aTotal(l);
                  const margin = a.cost ? amt - Number(a.cost) : null;
                  return (
                    <tr key={l.key}>
                      <td className="p-1 font-medium" dir="ltr">{a.tag} <span className="text-xs text-muted-foreground">{a.groupCode}</span></td>
                      <td className="p-1"><Input aria-label={`${t("saleWeight")} ${a.tag}`} dir="ltr" inputMode="decimal" className="w-28" value={l.weightKg} onChange={(e) => updA(l.key, { weightKg: e.target.value })} /></td>
                      <td className="p-1">{mode === "perKg"
                        ? <Input aria-label={`${t("pricePerKg")} ${a.tag}`} dir="ltr" inputMode="decimal" className="w-28" value={l.pricePerKg} onChange={(e) => updA(l.key, { pricePerKg: e.target.value })} />
                        : <Input aria-label={`${t("price")} ${a.tag}`} dir="ltr" inputMode="decimal" className="w-32" value={l.price} onChange={(e) => updA(l.key, { price: e.target.value })} />}</td>
                      <td className="whitespace-nowrap p-1 text-end tabular-nums" dir="ltr">{formatMoney(amt, locale)}</td>
                      {showCost && <td className="whitespace-nowrap p-1 text-end tabular-nums text-muted-foreground" dir="ltr">{a.cost ? formatMoney(a.cost, locale) : "—"}</td>}
                      {showCost && <td className={`whitespace-nowrap p-1 text-end tabular-nums ${margin !== null && margin < 0 ? "text-destructive" : ""}`} dir="ltr">{margin !== null && amt ? formatMoney(margin, locale) : ""}</td>}
                      <td className="p-1"><Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setAnimals((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="text-sm font-semibold">{t("otherLines")}</h2>
        {stock.map((l) => {
          const it = opts.items.find((i) => i.id === l.itemId);
          return (
            <div key={l.key} className="flex flex-wrap items-end gap-2">
              <Field label={t("stockItem")} htmlFor={`si${l.key}`} className="w-56">
                <Select id={`si${l.key}`} value={l.itemId} onChange={(e) => updS(l.key, { itemId: e.target.value })}>
                  <option value="">—</option>
                  {opts.items.map((i) => <option key={i.id} value={i.id}>{nm(i, locale)} ({formatNumber(i.stock, locale, 0)} {tu(i.unit)})</option>)}
                </Select>
              </Field>
              <Field label={t("quantity")} htmlFor={`sq${l.key}`}><Input id={`sq${l.key}`} dir="ltr" inputMode="decimal" className="w-28" value={l.quantity} onChange={(e) => updS(l.key, { quantity: e.target.value })} /></Field>
              <Field label={t("unitPrice")} htmlFor={`sp${l.key}`}><Input id={`sp${l.key}`} dir="ltr" inputMode="decimal" className="w-28" value={l.unitPrice} onChange={(e) => updS(l.key, { unitPrice: e.target.value })} /></Field>
              <Field label={t("revenueType")} htmlFor={`sr${l.key}`}>
                <Select id={`sr${l.key}`} value={l.revenue} onChange={(e) => updS(l.key, { revenue: e.target.value as SLine["revenue"] })} className="w-36">
                  <option value="CROP">{t("kind_CROP")}</option><option value="FRUIT">{t("kind_FRUIT")}</option><option value="OTHER">{t("kind_OTHER")}</option>
                </Select>
              </Field>
              {it && <span className="pb-2 text-xs text-muted-foreground" dir="auto">{t("avgCostIs", { cost: formatMoney(it.avgCost, locale) })}</span>}
              <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setStock((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button>
            </div>
          );
        })}
        {other.map((l) => (
          <div key={l.key} className="flex flex-wrap items-end gap-2">
            <Field label={t("type")} htmlFor={`ok${l.key}`}>
              <Select id={`ok${l.key}`} value={l.kind} onChange={(e) => updO(l.key, { kind: e.target.value as OLine["kind"] })} className="w-36">
                <option value="CROP">{t("kind_CROP")}</option><option value="FRUIT">{t("kind_FRUIT")}</option><option value="OTHER">{t("kind_OTHER")}</option>
              </Select>
            </Field>
            <Field label={t("description")} htmlFor={`od${l.key}`} className="w-64"><Input id={`od${l.key}`} value={l.description} onChange={(e) => updO(l.key, { description: e.target.value })} placeholder={t("descriptionExample")} /></Field>
            <Field label={t("quantity")} htmlFor={`oq${l.key}`}><Input id={`oq${l.key}`} dir="ltr" inputMode="decimal" className="w-28" value={l.quantity} onChange={(e) => updO(l.key, { quantity: e.target.value })} /></Field>
            <Field label={t("unitPrice")} htmlFor={`op${l.key}`}><Input id={`op${l.key}`} dir="ltr" inputMode="decimal" className="w-28" value={l.unitPrice} onChange={(e) => updO(l.key, { unitPrice: e.target.value })} /></Field>
            <Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setOther((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOther((ls) => [...ls, { key: newKey(), kind: "CROP", description: "", quantity: "1", unitPrice: "" }])}><Plus />{t("addCrop")}</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setStock((ls) => [...ls, { key: newKey(), itemId: "", quantity: "", unitPrice: "", revenue: "OTHER" }])}><Plus />{t("addStock")}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{t("otherHint")}</p>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{t("total")}: <span className="font-semibold tabular-nums" dir="ltr">{formatMoney(total, locale)}</span></p>
        <Button type="submit" disabled={pending || (!animals.length && !stock.length && !other.length)}>{t("save")}</Button>
      </div>
      <FormResult result={result} />
    </form>
  );
}
