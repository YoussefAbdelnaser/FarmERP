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
import { PurchaseHeader, emptyHeader, headerPayload, type HeaderState } from "@/components/forms/party-payment";
import { purchaseAction } from "@/app/actions/livestock";
import { issueStockAction, openingStockAction, stockCountAction } from "@/app/actions/inventory";
import { formatMoney, formatNumber } from "@/lib/format";
import type { FormOptions } from "@/modules/inventory/queries";

type Item = FormOptions["items"][number];
interface Line { key: string; itemId: string; quantity: string; price: string }
const blank = (): Line => ({ key: newKey(), itemId: "", quantity: "", price: "" });

/** Editable list of item lines. `priceLabel` adds a price/cost column. */
function LinesEditor({ items, lines, setLines, priceLabel, qtyLabel, showStock = true }: {
  items: Item[]; lines: Line[]; setLines: React.Dispatch<React.SetStateAction<Line[]>>; priceLabel?: string; qtyLabel: string; showStock?: boolean;
}) {
  const t = useTranslations("stock");
  const tu = useTranslations("units");
  const locale = useLocale();
  const upd = (k: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, ...p } : l)));
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="p-1 text-start font-medium">{t("item")}</th>
              {showStock && <th className="p-1 text-end font-medium">{t("inStock")}</th>}
              <th className="p-1 text-start font-medium">{qtyLabel}</th>
              {priceLabel && <th className="p-1 text-start font-medium">{priceLabel}</th>}
              {priceLabel && <th className="p-1 text-end font-medium">{t("lineTotal")}</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const it = items.find((x) => x.id === l.itemId);
              return (
                <tr key={l.key}>
                  <td className="p-1">
                    <Select aria-label={`${t("item")} ${i + 1}`} value={l.itemId} onChange={(e) => upd(l.key, { itemId: e.target.value })}>
                      <option value="">—</option>
                      {items.map((x) => <option key={x.id} value={x.id}>{nm(x, locale)} ({tu(x.unit)})</option>)}
                    </Select>
                  </td>
                  {showStock && <td className="p-1 text-end tabular-nums text-muted-foreground" dir="ltr">{it ? formatNumber(it.stock, locale, 1) : ""}</td>}
                  <td className="p-1"><Input aria-label={qtyLabel} dir="ltr" inputMode="decimal" value={l.quantity} onChange={(e) => upd(l.key, { quantity: e.target.value })} /></td>
                  {priceLabel && <td className="p-1"><Input aria-label={priceLabel} dir="ltr" inputMode="decimal" value={l.price} onChange={(e) => upd(l.key, { price: e.target.value })} /></td>}
                  {priceLabel && <td className="p-1 text-end tabular-nums" dir="ltr">{formatMoney(Number(l.quantity || 0) * Number(l.price || 0), locale)}</td>}
                  <td className="p-1"><Button type="button" variant="ghost" size="icon" aria-label={t("removeLine")} onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : ls))}><Trash2 /></Button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div><Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blank()])}><Plus />{t("addLine")}</Button></div>
    </div>
  );
}

const filled = (lines: Line[]) => lines.filter((l) => l.itemId && l.quantity.trim());

export function ReceiveStockForm({ opts, preselect }: { opts: FormOptions; preselect?: string }) {
  const t = useTranslations("stock");
  const locale = useLocale();
  const router = useRouter();
  const [header, setHeader] = React.useState<HeaderState>(() => emptyHeader(todayText()));
  const [lines, setLines] = React.useState<Line[]>(() => [{ ...blank(), itemId: preselect ?? "" }]);
  const [unitMode, setUnitMode] = React.useState<"unit" | "ton">("unit");
  const [key] = React.useState(newKey);
  const { pending, result, run } = useAction(purchaseAction);
  const subtotal = filled(lines).reduce((a, l) => a + Number(l.quantity) * Number(l.price || 0), 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // "per ton" entry: quantity typed in tons for KG items, price per ton -> convert to kg.
    const conv = (l: Line) => {
      const it = opts.items.find((x) => x.id === l.itemId);
      if (unitMode === "ton" && it?.unit === "KG") return { quantity: String(Number(l.quantity) * 1000), unitPrice: String(Number(l.price || 0) / 1000) };
      return { quantity: l.quantity.trim(), unitPrice: l.price.trim() || "0" };
    };
    const r = await run({ ...headerPayload(header), idempotencyKey: key, lines: filled(lines).map((l) => ({ kind: "INVENTORY" as const, itemId: l.itemId, ...conv(l) })) });
    if (r.ok) router.push("/inventory");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="p-4"><PurchaseHeader v={header} set={(p) => setHeader((h) => ({ ...h, ...p }))} opts={opts} /></Card>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t("items")}</h2>
          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={unitMode === "unit"} onChange={() => setUnitMode("unit")} />{t("perUnit")}</label>
            <label className="flex items-center gap-2"><input type="radio" checked={unitMode === "ton"} onChange={() => setUnitMode("ton")} />{t("perTon")}</label>
          </div>
        </div>
        <LinesEditor items={opts.items} lines={lines} setLines={setLines} qtyLabel={unitMode === "ton" ? t("qtyTons") : t("quantity")} priceLabel={unitMode === "ton" ? t("pricePerTon") : t("unitPrice")} />
        {unitMode === "ton" && <p className="text-xs text-muted-foreground">{t("perTonHint")}</p>}
      </Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{t("total")}: <span className="font-semibold tabular-nums" dir="ltr">{formatMoney(subtotal + Number(header.additionalCosts || 0) - Number(header.discount || 0), locale)}</span></p>
        <Button type="submit" disabled={pending}>{t("saveReceipt")}</Button>
      </div>
      <FormResult result={result} />
    </form>
  );
}

export function OpeningStockForm({ opts }: { opts: FormOptions }) {
  const t = useTranslations("stock");
  const router = useRouter();
  const [date, setDate] = React.useState("01/10/2026");
  const [lines, setLines] = React.useState<Line[]>([blank()]);
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(openingStockAction);
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ date, idempotencyKey: key, lines: filled(lines).map((l) => ({ itemId: l.itemId, quantity: l.quantity.trim(), unitCost: l.price.trim() || "0" })) });
      if (r.ok) { setLines([blank()]); setKey(newKey()); router.refresh(); }
    }}>
      <Card className="flex flex-col gap-3 p-4">
        <Field label={t("date")} htmlFor="od" hint="DD/MM/YYYY" className="max-w-48"><Input id="od" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <LinesEditor items={opts.items} lines={lines} setLines={setLines} qtyLabel={t("quantity")} priceLabel={t("unitCost")} />
      </Card>
      <div><Button type="submit" disabled={pending}>{t("saveOpening")}</Button></div>
      <FormResult result={result} success={t("savedOpening")} />
    </form>
  );
}

export function StockCountForm({ opts }: { opts: FormOptions }) {
  const t = useTranslations("stock");
  const tu = useTranslations("units");
  const locale = useLocale();
  const router = useRouter();
  const [date, setDate] = React.useState(todayText());
  const [reason, setReason] = React.useState("");
  const [counts, setCounts] = React.useState<Record<string, string>>({});
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(stockCountAction);
  const entered = opts.items.filter((i) => counts[i.id]?.trim());
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ date, reason, idempotencyKey: key, lines: entered.map((i) => ({ itemId: i.id, countedQty: counts[i.id].trim() })) });
      if (r.ok) { setCounts({}); setKey(newKey()); router.refresh(); }
    }}>
      <Card className="grid gap-4 p-4 sm:grid-cols-2">
        <Field label={t("date")} htmlFor="cd" hint="DD/MM/YYYY"><Input id="cd" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("reason")} htmlFor="cr"><Input id="cr" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} placeholder={t("countReasonExample")} /></Field>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-muted-foreground">
              <tr><th className="px-3 py-2 text-start font-medium">{t("item")}</th><th className="px-3 py-2 text-end font-medium">{t("systemQty")}</th><th className="px-3 py-2 text-start font-medium">{t("countedQty")}</th><th className="px-3 py-2 text-end font-medium">{t("difference")}</th><th className="px-3 py-2 text-end font-medium">{t("valueImpact")}</th></tr>
            </thead>
            <tbody className="divide-y">
              {opts.items.map((i) => {
                const c = counts[i.id];
                const diff = c?.trim() ? Number(c) - Number(i.stock) : null;
                return (
                  <tr key={i.id}>
                    <td className="px-3 py-1.5">{nm(i, locale)} <span className="text-xs text-muted-foreground">({tu(i.unit)})</span></td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{formatNumber(i.stock, locale, 3)}</td>
                    <td className="px-3 py-1.5"><Input aria-label={`${t("countedQty")} ${i.name}`} dir="ltr" inputMode="decimal" className="w-32" value={c ?? ""} onChange={(e) => setCounts({ ...counts, [i.id]: e.target.value })} /></td>
                    <td className={`px-3 py-1.5 text-end tabular-nums ${diff !== null && diff < 0 ? "text-destructive" : ""}`} dir="ltr">{diff !== null ? formatNumber(diff, locale, 3) : ""}</td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{diff !== null ? formatMoney(diff * Number(i.avgCost), locale) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div><Button type="submit" disabled={pending || !entered.length}>{t("saveCount")}</Button></div>
      <FormResult result={result} success={result?.ok ? t("savedCount", { n: Number(result.data ?? 0) }) : undefined} />
    </form>
  );
}

export function IssueStockForm({ opts, canOverride }: { opts: FormOptions; canOverride: boolean }) {
  const t = useTranslations("stock");
  const router = useRouter();
  const [date, setDate] = React.useState(todayText());
  const [groupId, setGroupId] = React.useState("");
  const [purpose, setPurpose] = React.useState("");
  const [override, setOverride] = React.useState("");
  const [lines, setLines] = React.useState<Line[]>([blank()]);
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run } = useAction(issueStockAction);
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ date, purpose, groupId: groupId || undefined, overrideReason: override.trim() || undefined, idempotencyKey: key, lines: filled(lines).map((l) => ({ itemId: l.itemId, quantity: l.quantity.trim() })) });
      if (r.ok) { setLines([blank()]); setKey(newKey()); router.refresh(); }
    }}>
      <Card className="grid gap-4 p-4 sm:grid-cols-3">
        <Field label={t("date")} htmlFor="id" hint="DD/MM/YYYY"><Input id="id" dir="ltr" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label={t("chargeTo")} htmlFor="ig" hint={t("chargeToHint")}>
          <Select id="ig" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">{t("generalUse")}</option>
            {opts.groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("purpose")} htmlFor="ip"><Input id="ip" value={purpose} onChange={(e) => setPurpose(e.target.value)} required minLength={2} /></Field>
      </Card>
      <Card className="p-4"><LinesEditor items={opts.items} lines={lines} setLines={setLines} qtyLabel={t("quantity")} /></Card>
      {canOverride && result && !result.ok && result.code === "NEGATIVE_STOCK" && (
        <Field label={t("overrideReason")} htmlFor="io" hint={t("overrideHint")}><Input id="io" value={override} onChange={(e) => setOverride(e.target.value)} /></Field>
      )}
      <div><Button type="submit" disabled={pending}>{t("saveIssue")}</Button></div>
      <FormResult result={result} success={t("savedIssue")} />
    </form>
  );
}
