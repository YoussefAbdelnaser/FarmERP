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
import { formatMoney } from "@/lib/format";
import type { FormOptions } from "@/modules/inventory/queries";

interface Row { key: string; tag: string; sex: "MALE" | "FEMALE"; breedId: string; weightKg: string; price: string; age: string; notes: string }
const blank = (tag = ""): Row => ({ key: newKey(), tag, sex: "MALE", breedId: "", weightKg: "", price: "", age: "", notes: "" });

export function LivestockPurchaseForm({ opts }: { opts: FormOptions }) {
  const t = useTranslations("livestockPurchase");
  const tc = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [header, setHeader] = React.useState<HeaderState>(() => emptyHeader(todayText()));
  const [groupMode, setGroupMode] = React.useState<"new" | "existing">(opts.groups.length ? "existing" : "new");
  const [groupId, setGroupId] = React.useState(opts.groups[0]?.id ?? "");
  const [ng, setNg] = React.useState({ code: "", name: "", speciesId: opts.species.find((s) => s.key === "buffalo")?.id ?? opts.species[0]?.id ?? "", projectedSaleDate: "", expectedPricePerKg: "" });
  const [priceMode, setPriceMode] = React.useState<"perHead" | "perKg" | "lot">("perHead");
  const [lotPrice, setLotPrice] = React.useState("");
  const [perKg, setPerKg] = React.useState("");
  const [rows, setRows] = React.useState<Row[]>([blank()]);
  const [bulk, setBulk] = React.useState({ count: "", prefix: "", price: "" });
  const [key] = React.useState(newKey);
  const { pending, result, run } = useAction(purchaseAction);

  const speciesId = groupMode === "new" ? ng.speciesId : opts.groups.find((g) => g.id === groupId)?.speciesId;
  const breeds = opts.breeds.filter((b) => b.speciesId === speciesId);
  const rowPrice = (r: Row) => (priceMode === "perKg" ? Math.round(Number(r.weightKg || 0) * Number(perKg || 0) * 100) / 100 : Number(r.price || 0));
  const total = priceMode === "lot" ? Number(lotPrice || 0) : rows.filter((r) => r.tag.trim()).reduce((a, r) => a + rowPrice(r), 0);
  const upd = (k: string, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...p } : r)));

  const addBulk = () => {
    const n = Math.min(Number(bulk.count) || 0, 200);
    if (!n) return;
    const start = rows.filter((r) => r.tag.trim()).length;
    // With a prefix, tags are numbered (C-01, C-02...); without one, rows are left empty to type each tag.
    const fresh = Array.from({ length: n }, (_, i) => ({ ...blank(bulk.prefix.trim() ? `${bulk.prefix.trim()}${String(start + i + 1).padStart(2, "0")}` : ""), price: bulk.price }));
    setRows((rs) => [...rs.filter((r) => r.tag.trim() || r.weightKg || r.price || r.notes), ...fresh]);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const opt = (s: string) => (s.trim() ? s.trim() : undefined);
    const animals = rows.filter((r) => r.tag.trim()).map((r) => ({
      tag: r.tag.trim(), sex: r.sex, breedId: opt(r.breedId), weightKg: opt(r.weightKg),
      price: priceMode === "perHead" ? opt(r.price) : undefined,
      estimatedAgeMonths: opt(r.age), notes: opt(r.notes),
    }));
    const res = await run({
      ...headerPayload(header), idempotencyKey: key,
      lines: [{
        kind: "LIVESTOCK",
        ...(groupMode === "existing" ? { groupId } : { newGroup: { code: ng.code.trim(), name: ng.name.trim(), speciesId: ng.speciesId, projectedSaleDate: opt(ng.projectedSaleDate), expectedPricePerKg: opt(ng.expectedPricePerKg) } }),
        lotPrice: priceMode === "lot" ? opt(lotPrice) : undefined,
        pricePerKg: priceMode === "perKg" ? opt(perKg) : undefined,
        animals,
      }],
    });
    if (res.ok) router.push("/livestock");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="p-4"><PurchaseHeader v={header} set={(p) => setHeader((h) => ({ ...h, ...p }))} opts={opts} /></Card>

      <Card className="flex flex-col gap-4 p-4">
        <h2 className="text-sm font-semibold">{t("group")}</h2>
        <div className="flex gap-4 text-sm">
          {opts.groups.length > 0 && (
            <label className="flex items-center gap-2"><input type="radio" checked={groupMode === "existing"} onChange={() => setGroupMode("existing")} />{t("existingGroup")}</label>
          )}
          <label className="flex items-center gap-2"><input type="radio" checked={groupMode === "new"} onChange={() => setGroupMode("new")} />{t("newGroup")}</label>
        </div>
        {groupMode === "existing" ? (
          <Field label={t("group")} htmlFor="grp" className="max-w-sm">
            <Select id="grp" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {opts.groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
            </Select>
          </Field>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label={t("groupCode")} htmlFor="gcode" hint={t("groupCodeHint")}>
              <Input id="gcode" dir="ltr" value={ng.code} onChange={(e) => setNg({ ...ng, code: e.target.value })} required />
            </Field>
            <Field label={t("groupName")} htmlFor="gname">
              <Input id="gname" value={ng.name} onChange={(e) => setNg({ ...ng, name: e.target.value })} required />
            </Field>
            <Field label={t("species")} htmlFor="gsp">
              <Select id="gsp" value={ng.speciesId} onChange={(e) => setNg({ ...ng, speciesId: e.target.value })}>
                {opts.species.map((s) => <option key={s.id} value={s.id}>{nm(s, locale)}</option>)}
              </Select>
            </Field>
            <Field label={t("projectedSale")} htmlFor="gps" hint="DD/MM/YYYY">
              <Input id="gps" dir="ltr" value={ng.projectedSaleDate} onChange={(e) => setNg({ ...ng, projectedSaleDate: e.target.value })} />
            </Field>
            <Field label={t("expectedPrice")} htmlFor="gep">
              <Input id="gep" dir="ltr" inputMode="decimal" value={ng.expectedPricePerKg} onChange={(e) => setNg({ ...ng, expectedPricePerKg: e.target.value })} />
            </Field>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold">{t("animals")} ({rows.filter((r) => r.tag.trim()).length})</h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={priceMode === "perHead"} onChange={() => setPriceMode("perHead")} />{t("pricePerHead")}</label>
            <label className="flex items-center gap-2"><input type="radio" checked={priceMode === "perKg"} onChange={() => setPriceMode("perKg")} />{t("pricePerKg")}</label>
            <label className="flex items-center gap-2"><input type="radio" checked={priceMode === "lot"} onChange={() => setPriceMode("lot")} />{t("lotPrice")}</label>
            {priceMode === "perKg" && <Input aria-label={t("pricePerKgValue")} dir="ltr" inputMode="decimal" className="w-32" value={perKg} onChange={(e) => setPerKg(e.target.value)} placeholder="185" />}
            {priceMode === "lot" && <Input aria-label={t("lotPrice")} dir="ltr" inputMode="decimal" className="w-36" value={lotPrice} onChange={(e) => setLotPrice(e.target.value)} placeholder="0.00" />}
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2 rounded-md bg-muted/40 p-3">
          <Field label={t("addCount")} htmlFor="bc"><Input id="bc" dir="ltr" inputMode="numeric" className="w-20" value={bulk.count} onChange={(e) => setBulk({ ...bulk, count: e.target.value })} /></Field>
          <Field label={t("tagPrefix")} htmlFor="bp" hint={t("tagPrefixHint")}><Input id="bp" dir="ltr" className="w-28" value={bulk.prefix} onChange={(e) => setBulk({ ...bulk, prefix: e.target.value })} /></Field>
          {priceMode === "perHead" && <Field label={t("priceEach")} htmlFor="bpr"><Input id="bpr" dir="ltr" inputMode="decimal" className="w-32" value={bulk.price} onChange={(e) => setBulk({ ...bulk, price: e.target.value })} placeholder="42000" /></Field>}
          <Button type="button" variant="outline" onClick={addBulk}><Plus />{t("addRows")}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-muted-foreground">
              <tr className="text-start">
                <th className="px-1 py-1 text-start font-medium">{t("tag")}</th>
                <th className="px-1 py-1 text-start font-medium">{t("sex")}</th>
                <th className="px-1 py-1 text-start font-medium">{t("breed")}</th>
                <th className="px-1 py-1 text-start font-medium">{t("arrivalWeight")}</th>
                <th className="px-1 py-1 text-start font-medium">{t("ageMonths")}</th>
                {priceMode !== "lot" && <th className="px-1 py-1 text-start font-medium">{t("price")}</th>}
                <th className="px-1 py-1 text-start font-medium">{t("notes")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key}>
                  <td className="p-1"><Input aria-label={`${t("tag")} ${i + 1}`} dir="ltr" value={r.tag} onChange={(e) => upd(r.key, { tag: e.target.value })} /></td>
                  <td className="p-1">
                    <Select aria-label={t("sex")} value={r.sex} onChange={(e) => upd(r.key, { sex: e.target.value as Row["sex"] })}>
                      <option value="MALE">{t("male")}</option><option value="FEMALE">{t("female")}</option>
                    </Select>
                  </td>
                  <td className="p-1">
                    <Select aria-label={t("breed")} value={r.breedId} onChange={(e) => upd(r.key, { breedId: e.target.value })}>
                      <option value="">—</option>
                      {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </Select>
                  </td>
                  <td className="p-1"><Input aria-label={t("arrivalWeight")} dir="ltr" inputMode="decimal" value={r.weightKg} onChange={(e) => upd(r.key, { weightKg: e.target.value })} /></td>
                  <td className="p-1"><Input aria-label={t("ageMonths")} dir="ltr" inputMode="numeric" className="w-20" value={r.age} onChange={(e) => upd(r.key, { age: e.target.value })} /></td>
                  {priceMode === "perHead" && <td className="p-1"><Input aria-label={t("price")} dir="ltr" inputMode="decimal" value={r.price} onChange={(e) => upd(r.key, { price: e.target.value })} /></td>}
                  {priceMode === "perKg" && <td className="whitespace-nowrap p-1 px-3 text-end tabular-nums text-muted-foreground" dir="ltr">{r.weightKg && perKg ? formatMoney(rowPrice(r), locale) : "—"}</td>}
                  <td className="p-1"><Input aria-label={t("notes")} value={r.notes} onChange={(e) => upd(r.key, { notes: e.target.value })} /></td>
                  <td className="p-1">
                    <Button type="button" variant="ghost" size="icon" aria-label={tc("remove")} onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))}><Trash2 /></Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div><Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, blank()])}><Plus />{t("addAnimal")}</Button></div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">{t("total")}: <span className="font-semibold tabular-nums" dir="ltr">{formatMoney(total + Number(header.additionalCosts || 0) - Number(header.discount || 0), locale)}</span></p>
        <Button type="submit" disabled={pending}>{t("save")}</Button>
      </div>
      <FormResult result={result} />
    </form>
  );
}
