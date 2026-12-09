import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { requirePermission } from "@/core/auth/session";
import { REPORTS, REPORT_GROUPS } from "@/modules/reports/registry";
import { PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return { title: (await getTranslations("reports"))("title") };
}

export default async function ReportsPage() {
  await requirePermission("reports.view");
  const t = await getTranslations("reports");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      {REPORT_GROUPS.map((g) => (
        <section key={g} className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t(`group_${g}`)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {REPORTS.filter((r) => r.group === g).map((r) => {
              const Icon = r.icon;
              const body = (
                <Card className={cn("flex h-full flex-col gap-2 p-4", r.href ? "transition-colors hover:border-primary" : "opacity-70")}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium"><Icon className="size-4 text-primary" />{t(`r_${r.key}`)}</span>
                    {!r.href && <Badge title={t("plannedHint")}>{t("planned")}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">{t(`r_${r.key}_desc`)}</p>
                  {r.href && <span className="mt-auto flex items-center gap-1 text-sm text-primary">{t("open")}<ArrowRight className="size-4 rtl:rotate-180" /></span>}
                </Card>
              );
              return r.href ? <Link key={r.key} href={r.href}>{body}</Link> : <div key={r.key}>{body}</div>;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
