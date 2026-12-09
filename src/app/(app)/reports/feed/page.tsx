import { getLocale, getTranslations } from "next-intl/server";
import { FileSpreadsheet, FileText, Info } from "lucide-react";
import { requirePermission, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, todayCairo } from "@/core/dates";
import { previousPeriod } from "@/core/calc/report-period";
import { buildFeedReport, feedReportOptions } from "@/modules/reports/feed";
import { feedFilterQuery, parseFeedFilters, type SearchParams } from "@/modules/reports/filters";
import { PageHeader, EmptyState } from "@/components/layout/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ReportFilters } from "@/components/reports/report-filters";
import { PrintButton } from "@/components/reports/print-button";
import { BatchFeedSection, IngredientSummaryTable, SpeciesTotalsTable, SummaryCharts, localName, type Fmt } from "@/components/reports/feed-sections";

/** A date inside a sentence, isolated left-to-right so it reads correctly in Arabic. */
const ltr = (date: Date) => `\u2066${formatDate(date)}\u2069`;

export async function generateMetadata() {
  return { title: (await getTranslations("reportFeed"))("title") };
}

export default async function FeedReportPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requirePermission("reports.view");
  const filters = parseFeedFilters(await searchParams, todayCairo());
  const [t, tf, locale, options, farm] = await Promise.all([
    getTranslations("reports"), getTranslations("reportFeed"), getLocale(), feedReportOptions(),
    prisma.farm.findFirst({ select: { name: true, nameAr: true } }),
  ]);
  const report = await buildFeedReport(prisma, filters);
  const f: Fmt = { locale, showMoney: can(user, "finance.view_amounts") };
  const p = filters.period;
  const q = (extra: Record<string, string>) => `/reports/feed/export?${feedFilterQuery(filters, extra)}`;
  const prev = filters.compare ? previousPeriod(p) : null;
  const farmName = farm ? (locale === "ar" && farm.nameAr ? farm.nameAr : farm.name) : "";

  return (
    <div className="flex flex-col gap-4 print:block">
      <div className="print:hidden"><PageHeader
        title={tf("title")} section={t("title")} back="/reports"
        actions={<div className="flex flex-wrap gap-2 print:hidden">
          <a href={q({ format: "xlsx" })} className={buttonVariants()}><FileSpreadsheet />{t("excel")}</a>
          <a href={q({ format: "csv", table: "summary" })} className={buttonVariants({ variant: "outline" })}><FileText />{t("csvSummary")}</a>
          <a href={q({ format: "csv", table: "daily" })} className={buttonVariants({ variant: "outline" })}><FileText />{t("csvDaily")}</a>
          <PrintButton label={t("print")} />
        </div>}
      /></div>

      <Card className="p-4 print:hidden">
        <ReportFilters
          values={{
            period: p.preset, from: formatDate(p.from), to: formatDate(p.to),
            species: filters.speciesId ?? "", batch: filters.groupId ?? "", compare: filters.compare, planned: filters.showPlanned,
          }}
          species={options.species.map((s) => ({ id: s.id, name: localName(s, f) }))}
          batches={options.groups}
          showPlanned
        />
      </Card>

      {/* Header block for print (the page header and filters are hidden). */}
      <div className="hidden flex-col gap-0.5 print:flex">
        <span className="font-semibold">{farmName}</span>
        <span className="text-lg font-semibold">{tf("title")}</span>
      </div>
      <p className="text-sm text-muted-foreground">
        {t("periodLabel", { from: ltr(p.from), to: ltr(p.to) })}
        {p.through < p.to && p.through >= p.from && <> · {t("throughToday", { date: ltr(p.through) })}</>}
        {prev && <> · {tf("previousPeriod", { from: ltr(prev.from), to: ltr(prev.to) })}</>}
      </p>

      {report.unverifiedEntries > 0 && (
        <p className="flex items-start gap-2 rounded-md border border-warning/50 bg-warning/10 p-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0" />{t("unverified", { count: report.unverifiedEntries })}
        </p>
      )}
      {!f.showMoney && <p className="text-sm text-muted-foreground">{t("moneyHidden")}</p>}

      {p.through < p.from ? <Card><EmptyState>{t("futurePeriod")}</EmptyState></Card>
        : !report.species.length ? <Card><EmptyState>{t("noData")}</EmptyState></Card> : (
          <>
            <Card className="break-inside-avoid print:mt-3">
              <CardHeader><CardTitle>{tf("farmSummary")}</CardTitle></CardHeader>
              <SummaryCharts report={report} f={f} />
              <IngredientSummaryTable summary={report.farm} ingredients={report.ingredients} previous={report.previous} f={f} />
              <CardHeader className="pt-4"><CardTitle>{tf("speciesTotals")}</CardTitle></CardHeader>
              <SpeciesTotalsTable species={report.species} farm={report.farm} f={f} />
            </Card>

            {report.species.map((s) => (
              <section key={s.id} className="flex flex-col gap-4 print:block print:break-before-page">
                <h2 className="mt-2 text-lg font-semibold">{localName(s, f)}</h2>
                {s.batches.map((b, i) => (
                  <BatchFeedSection key={b.id} batch={b} report={report} f={f} showPlanned={filters.showPlanned} speciesName={localName(s, f)} pageBreak={i > 0} />
                ))}
                <Card className="break-inside-avoid print:mt-4">
                  <CardHeader><CardTitle>{tf("speciesSubtotal")}: {localName(s, f)}</CardTitle></CardHeader>
                  <IngredientSummaryTable summary={s.summary} ingredients={report.ingredients} f={f} />
                </Card>
              </section>
            ))}
          </>
        )}
    </div>
  );
}
