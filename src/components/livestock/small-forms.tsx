"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, nm, useAction } from "@/components/forms/form-kit";
import { marketPriceAction, saveGroupAction, updateAnimalAction } from "@/app/actions/livestock";

type Species = { id: string; key: string; name: string; nameAr: string | null };

export function MarketPriceForm({ species, defaultDate }: { species: Species[]; defaultDate: string }) {
  const t = useTranslations("marketPrices");
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = React.useState({ speciesId: species[0]?.id ?? "", effectiveDate: defaultDate, pricePerKg: "", source: "" });
  const { pending, result, run } = useAction(marketPriceAction);
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); const r = await run({ ...v, source: v.source || undefined }); if (r.ok) { setV({ ...v, pricePerKg: "", source: "" }); router.refresh(); } }}>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t("species")} htmlFor="ms">
          <Select id="ms" value={v.speciesId} onChange={(e) => setV({ ...v, speciesId: e.target.value })}>
            {species.map((s) => <option key={s.id} value={s.id}>{nm(s, locale)}</option>)}
          </Select>
        </Field>
        <Field label={t("date")} htmlFor="md" hint="DD/MM/YYYY"><Input id="md" dir="ltr" value={v.effectiveDate} onChange={(e) => setV({ ...v, effectiveDate: e.target.value })} required /></Field>
        <Field label={t("pricePerKg")} htmlFor="mp"><Input id="mp" dir="ltr" inputMode="decimal" value={v.pricePerKg} onChange={(e) => setV({ ...v, pricePerKg: e.target.value })} required /></Field>
        <Field label={t("source")} htmlFor="msrc"><Input id="msrc" value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })} /></Field>
      </div>
      <div><Button type="submit" disabled={pending}>{t("save")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}

export function GroupForm({ species, defaultDate, group }: {
  species: Species[]; defaultDate: string;
  group?: { id: string; code: string; name: string; speciesId: string; startDate: string; projectedSaleDate: string; expectedPricePerKg: string; notes: string };
}) {
  const t = useTranslations("groups");
  const locale = useLocale();
  const router = useRouter();
  const [v, setV] = React.useState(group ?? { code: "", name: "", speciesId: species[0]?.id ?? "", startDate: defaultDate, projectedSaleDate: "", expectedPricePerKg: "", notes: "" });
  const { pending, result, run } = useAction(saveGroupAction);
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run({ code: v.code, name: v.name, speciesId: v.speciesId, startDate: v.startDate, projectedSaleDate: opt(v.projectedSaleDate), expectedPricePerKg: opt(v.expectedPricePerKg), notes: opt(v.notes) }, group?.id);
      if (r.ok) { if (!group) setV({ ...v, code: "", name: "" }); router.refresh(); }
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("code")} htmlFor="gc"><Input id="gc" dir="ltr" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} required /></Field>
        <Field label={t("name")} htmlFor="gn"><Input id="gn" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} required /></Field>
        <Field label={t("species")} htmlFor="gs">
          <Select id="gs" value={v.speciesId} onChange={(e) => setV({ ...v, speciesId: e.target.value })}>
            {species.map((s) => <option key={s.id} value={s.id}>{nm(s, locale)}</option>)}
          </Select>
        </Field>
        <Field label={t("startDate")} htmlFor="gsd" hint="DD/MM/YYYY"><Input id="gsd" dir="ltr" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} required /></Field>
        <Field label={t("projectedSale")} htmlFor="gpd" hint="DD/MM/YYYY"><Input id="gpd" dir="ltr" value={v.projectedSaleDate} onChange={(e) => setV({ ...v, projectedSaleDate: e.target.value })} /></Field>
        <Field label={t("expectedPrice")} htmlFor="gep"><Input id="gep" dir="ltr" inputMode="decimal" value={v.expectedPricePerKg} onChange={(e) => setV({ ...v, expectedPricePerKg: e.target.value })} /></Field>
      </div>
      <div><Button type="submit" disabled={pending}>{t(group ? "update" : "create")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}

export function AnimalEditForm({ animal, breeds }: {
  animal: { id: string; tag: string; sex: "MALE" | "FEMALE"; breedId: string; birthDate: string; estimatedAgeMonths: string; notes: string };
  breeds: { id: string; name: string }[];
}) {
  const t = useTranslations("animal");
  const router = useRouter();
  const [v, setV] = React.useState(animal);
  const { pending, result, run } = useAction(updateAnimalAction);
  const opt = (s: string) => (s.trim() ? s.trim() : undefined);
  return (
    <form className="flex flex-col gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const r = await run(animal.id, { tag: v.tag, sex: v.sex, breedId: opt(v.breedId) ?? null, birthDate: opt(v.birthDate) ?? null, estimatedAgeMonths: opt(v.estimatedAgeMonths) ?? null, notes: opt(v.notes) });
      if (r.ok) router.refresh();
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("tag")} htmlFor="at"><Input id="at" dir="ltr" value={v.tag} onChange={(e) => setV({ ...v, tag: e.target.value })} required /></Field>
        <Field label={t("sex")} htmlFor="as">
          <Select id="as" value={v.sex} onChange={(e) => setV({ ...v, sex: e.target.value as "MALE" | "FEMALE" })}>
            <option value="MALE">{t("male")}</option><option value="FEMALE">{t("female")}</option>
          </Select>
        </Field>
        <Field label={t("breed")} htmlFor="ab">
          <Select id="ab" value={v.breedId} onChange={(e) => setV({ ...v, breedId: e.target.value })}>
            <option value="">—</option>
            {breeds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label={t("birthDate")} htmlFor="abd" hint="DD/MM/YYYY"><Input id="abd" dir="ltr" value={v.birthDate} onChange={(e) => setV({ ...v, birthDate: e.target.value })} /></Field>
        <Field label={t("ageMonths")} htmlFor="aam"><Input id="aam" dir="ltr" inputMode="numeric" value={v.estimatedAgeMonths} onChange={(e) => setV({ ...v, estimatedAgeMonths: e.target.value })} /></Field>
        <Field label={t("notes")} htmlFor="an"><Input id="an" value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
      </div>
      <div><Button type="submit" variant="outline" disabled={pending}>{t("saveDetails")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}
