"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { completeSetup } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELDS = [
  { name: "farmName", type: "text", required: true },
  { name: "location", type: "text" },
  { name: "totalAreaFeddan", type: "number", step: "0.01", dir: "ltr" },
  { name: "recordsStart", type: "text", required: true, placeholder: "01/10/2026", dir: "ltr" },
  { name: "ownerName", type: "text", required: true },
  { name: "ownerEmail", type: "email", required: true, dir: "ltr" },
  { name: "password", type: "password", required: true, dir: "ltr" },
] as const;

const LABEL: Record<string, string> = { totalAreaFeddan: "totalArea", ownerEmail: "ownerEmail" };

export function SetupForm() {
  const t = useTranslations("setup");
  const [state, action, pending] = useActionState(completeSetup, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {FIELDS.map((f) => (
        <div key={f.name} className="flex flex-col gap-1.5">
          <Label htmlFor={f.name}>{t(LABEL[f.name] ?? f.name)}</Label>
          <Input
            id={f.name} name={f.name} type={f.type} required={"required" in f}
            step={"step" in f ? f.step : undefined} placeholder={"placeholder" in f ? f.placeholder : undefined}
            dir={"dir" in f ? f.dir : undefined} autoComplete={f.name === "password" ? "new-password" : undefined}
          />
          {f.name === "password" && <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>}
          {state?.fieldErrors?.[f.name] && <p className="text-xs text-destructive">{f.name === "password" ? t("passwordHint") : "✕"}</p>}
        </div>
      ))}
      {state?.error && <p role="alert" className="text-sm text-destructive">{t("alreadyDone")}</p>}
      <Button type="submit" disabled={pending}>{t("create")}</Button>
    </form>
  );
}
