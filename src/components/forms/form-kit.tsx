"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export type Result<T = unknown> = { ok: true; data?: T } | { ok: false; code: string; message: string; fields?: string[] };

/** Calls a server action, tracks pending state and the last result. */
export function useAction<A extends unknown[], T>(action: (...args: A) => Promise<Result<T>>) {
  const [pending, start] = React.useTransition();
  const [result, setResult] = React.useState<Result<T> | null>(null);
  const run = (...args: A) =>
    new Promise<Result<T>>((resolve) =>
      start(async () => {
        let r: Result<T>;
        try { r = await action(...args); } catch { r = { ok: false, code: "UNEXPECTED", message: "Unexpected error" }; }
        setResult(r);
        resolve(r);
      }),
    );
  return { pending, result, run, reset: () => setResult(null) };
}

export function FormResult({ result, success }: { result: Result | null; success?: string }) {
  const t = useTranslations("errors");
  if (!result) return null;
  if (result.ok) return success ? <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">{success}</p> : null;
  const known = t.has(result.code);
  return (
    <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
      <p className="font-medium">{known ? t(result.code) : t("UNEXPECTED")}</p>
      {result.message && result.code !== "UNEXPECTED" && <p className="mt-0.5 text-xs opacity-80" dir="auto">{result.message}</p>}
    </div>
  );
}

export function Field({ label, hint, className, children, htmlFor }: { label: string; hint?: string; className?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Today's date as DD/MM/YYYY in Cairo time. */
export function todayText() {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
  return p;
}

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

/** Localised name helper for records with optional Arabic names. */
export const nm = (r: { name: string; nameAr?: string | null }, locale: string) => (locale === "ar" && r.nameAr ? r.nameAr : r.name);
