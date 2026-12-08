import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { getCurrentUser, can } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { formatDate, isoDate, todayCairo } from "@/core/dates";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale } from "@/i18n/config";
import { buildFeedReport } from "@/modules/reports/feed";
import { feedReportTables, feedReportWorkbook } from "@/modules/reports/feed-export";
import { parseFeedFilters } from "@/modules/reports/filters";
import { toCsv, workbookBuffer } from "@/modules/reports/export";

/**
 * Excel / CSV export of the feed report, with the same filters as the page. Permissions are
 * checked again here: reports.view to export at all, finance.view_amounts for any money column.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!can(user, "reports.view")) return new Response("Forbidden", { status: 403 });

  const sp = Object.fromEntries(request.nextUrl.searchParams);
  const filters = parseFeedFilters(sp, todayCairo());
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale) ? cookieLocale : DEFAULT_LOCALE;
  const [t, tr, farm, report] = await Promise.all([
    getTranslations({ locale, namespace: "reportFeed" }),
    getTranslations({ locale, namespace: "reports" }),
    prisma.farm.findFirst({ select: { name: true, nameAr: true } }),
    buildFeedReport(prisma, filters),
  ]);
  const showMoney = can(user, "finance.view_amounts");

  const p = filters.period;
  const parts = [tr("periodLabel", { from: formatDate(p.from), to: formatDate(p.to) })];
  const species = report.species.find((s) => s.id === filters.speciesId);
  if (species) parts.push(`${tr("species")}: ${locale === "ar" && species.nameAr ? species.nameAr : species.name}`);
  const batch = report.species.flatMap((s) => s.batches).find((b) => b.id === filters.groupId);
  if (batch) parts.push(`${tr("batch")}: ${batch.code}`);
  const opts = {
    locale, showMoney, t: t as (k: string, v?: Record<string, string | number>) => string,
    farmName: farm ? (locale === "ar" && farm.nameAr ? farm.nameAr : farm.name) : "",
    filtersLabel: parts.join(" · "),
  };
  const base = `feed-report_${isoDate(p.from)}_${isoDate(p.to)}`;
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

  if (sp.format === "csv") {
    const tables = feedReportTables(report, opts);
    const table = tables.find((x) => x.key === sp.table) ?? tables[0];
    return new Response(toCsv(table, { showMoney }), {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}_${table.key.replace(/[^\w.-]/g, "_")}.csv"` },
    });
  }
  const buffer = await workbookBuffer(feedReportWorkbook(report, opts));
  return new Response(new Uint8Array(buffer), {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
    },
  });
}
