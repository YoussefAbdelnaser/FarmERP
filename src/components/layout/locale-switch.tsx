"use client";

import { useTransition } from "react";
import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { setLocale } from "@/app/actions/preferences";

export function LocaleSwitch() {
  const locale = useLocale();
  const t = useTranslations("common");
  const [pending, start] = useTransition();
  const target = locale === "ar" ? "en" : "ar";
  return (
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(() => setLocale(target))} aria-label={t("language")}>
      <Languages />
      {target === "ar" ? t("switchToArabic") : t("switchToEnglish")}
    </Button>
  );
}
