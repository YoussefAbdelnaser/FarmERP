"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, nm, useAction } from "@/components/forms/form-kit";
import { saveItemAction } from "@/app/actions/inventory";
import type { FormOptions } from "@/modules/inventory/queries";

export const UNITS = ["KG", "TON", "GRAM", "LITER", "MILLILITER", "PIECE", "BAG", "BOX", "DOSE", "BOTTLE", "METER", "SQUARE_METER", "HOUR"] as const;

export interface ItemValues {
  sku: string; name: string; categoryId: string; unit: (typeof UNITS)[number]; minStock: string; price: string; description: string;
}

export function ItemForm({ opts, item, unitLocked }: { opts: FormOptions; item?: ItemValues & { id: string }; unitLocked?: boolean }) {
  const t = useTranslations("item");
  const tu = useTranslations("units");
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = React.useState<ItemValues>(item ?? {
    sku: "", name: "", categoryId: opts.categories[0]?.id ?? "", unit: "KG", minStock: "", price: "", description: "",
  });
  const { pending, result, run } = useAction(saveItemAction);
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  const set = (p: Partial<ItemValues>) => setV((x) => ({ ...x, ...p }));

  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({
        sku: opt(v.sku), name: v.name, categoryId: v.categoryId, unit: v.unit, minStock: opt(v.minStock) ?? "0", price: opt(v.price), description: opt(v.description),
      }, item?.id);
      if (r.ok) router.push(item ? `/inventory/${item.id}` : "/inventory");
    }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label={t("name")} htmlFor="n"><Input id="n" value={v.name} onChange={(e) => set({ name: e.target.value })} required /></Field>
        <Field label={t("sku")} htmlFor="sku" hint={t("skuHint")}><Input id="sku" dir="ltr" value={v.sku} onChange={(e) => set({ sku: e.target.value })} /></Field>
        <Field label={t("category")} htmlFor="c">
          <Select id="c" value={v.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            {opts.categories.map((c) => <option key={c.id} value={c.id}>{nm(c, locale)}</option>)}
          </Select>
        </Field>
        <Field label={t("unit")} htmlFor="u" hint={unitLocked ? t("unitLocked") : undefined}>
          <Select id="u" value={v.unit} disabled={unitLocked} onChange={(e) => set({ unit: e.target.value as ItemValues["unit"] })}>
            {UNITS.map((u) => <option key={u} value={u}>{tu(u)}</option>)}
          </Select>
        </Field>
        <Field label={t("minStock")} htmlFor="ms" hint={t("minStockHint")}><Input id="ms" dir="ltr" inputMode="decimal" value={v.minStock} onChange={(e) => set({ minStock: e.target.value })} /></Field>
        <Field label={t("price")} htmlFor="pr" hint={t("priceHint")}><Input id="pr" dir="ltr" inputMode="decimal" value={v.price} onChange={(e) => set({ price: e.target.value })} /></Field>
        <Field label={t("description")} htmlFor="d" className="sm:col-span-2"><Input id="d" value={v.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      </div>
      <div><Button type="submit" disabled={pending}>{t(item ? "update" : "create")}</Button></div>
      <FormResult result={result} />
    </form>
  );
}
