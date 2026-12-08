"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormResult, useAction } from "@/components/forms/form-kit";
import { deleteItemAction } from "@/app/actions/inventory";

/** Deletes an inventory item after the user confirms. `compact` shows only the icon (for table rows). */
export function DeleteItemButton({ id, name, compact }: { id: string; name: string; compact?: boolean }) {
  const t = useTranslations("item");
  const router = useRouter();
  const { pending, result, run } = useAction(deleteItemAction);
  return (
    <div className="flex flex-col items-end gap-2">
      <Button
        type="button" variant="outline" size={compact ? "sm" : "default"} disabled={pending}
        aria-label={`${t("delete")} ${name}`} title={t("delete")}
        className="text-destructive"
        onClick={async () => {
          if (!window.confirm(t("deleteConfirm", { name }))) return;
          const r = await run(id);
          if (r.ok) { router.push("/inventory"); router.refresh(); }
        }}
      >
        <Trash2 />{!compact && t("delete")}
      </Button>
      <FormResult result={result} />
    </div>
  );
}
