"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormResult, useAction } from "./form-kit";
import { verifyPurchaseAction } from "@/app/actions/livestock";

export function VerifyPurchaseButton({ id }: { id: string }) {
  const t = useTranslations("purchasing");
  const router = useRouter();
  const { pending, result, run } = useAction(verifyPurchaseAction);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" disabled={pending} onClick={async () => { const r = await run(id); if (r.ok) router.refresh(); }}>
        <CheckCircle2 />{t("verify")}
      </Button>
      {result && !result.ok && <FormResult result={result} />}
    </div>
  );
}
