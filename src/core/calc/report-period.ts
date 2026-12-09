import { daysBetween, isoDate, parseDate } from "../dates";

/**
 * Report periods (pure). Every report filters by a date range kept in the URL so a view can be
 * bookmarked: a preset (this month, last month, this year) or a custom from/to. Default: this month.
 */
export const PERIOD_PRESETS = ["this-month", "last-month", "this-year", "custom"] as const;
export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export interface ReportPeriod {
  preset: PeriodPreset;
  /** First day of the period. */
  from: Date;
  /** Last day of the period (may be after today for the current month or year). */
  to: Date;
  /** Last day with data so far: min(to, today). Before `from` when the whole period is in the future. */
  through: Date;
}

const utc = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day));
const monthEnd = (y: number, m: number) => utc(y, m + 1, 0);
export const addDays = (date: Date, n: number) => new Date(date.getTime() + n * 86_400_000);

/** Longest custom range a report accepts (keeps daily grids and exports a sane size). */
export const MAX_PERIOD_DAYS = 400;

export function resolvePeriod(params: { period?: string; from?: string; to?: string }, today: Date): ReportPeriod {
  const y = today.getUTCFullYear(), m = today.getUTCMonth();
  const preset = (PERIOD_PRESETS as readonly string[]).includes(params.period ?? "") ? (params.period as PeriodPreset) : null;
  let from: Date, to: Date, chosen: PeriodPreset;

  const customFrom = params.from ? parseDate(params.from) : null;
  const customTo = params.to ? parseDate(params.to) : null;
  if ((preset === "custom" || (!preset && (customFrom || customTo))) && customFrom && customTo && customTo >= customFrom
      && daysBetween(customFrom, customTo) < MAX_PERIOD_DAYS) {
    chosen = "custom"; from = customFrom; to = customTo;
  } else if (preset === "last-month") {
    chosen = "last-month"; from = utc(y, m - 1, 1); to = monthEnd(y, m - 1);
  } else if (preset === "this-year") {
    chosen = "this-year"; from = utc(y, 0, 1); to = utc(y, 11, 31);
  } else {
    chosen = "this-month"; from = utc(y, m, 1); to = monthEnd(y, m);
  }
  const through = to < today ? to : today;
  return { preset: chosen, from, to, through };
}

/**
 * The period to compare with, like for like over the days that have data:
 * a complete month compares with the whole previous month; a month in progress with the same days
 * of the previous month (clamped to its end); a year with the same dates a year earlier;
 * a custom range of whole months the same number of months before it; any other custom range the
 * same number of days immediately before it.
 */
export function previousPeriod(p: ReportPeriod): { from: Date; to: Date } {
  const shift = (date: Date, months: number) => {
    const y = date.getUTCFullYear(), mo = date.getUTCMonth() + months;
    const last = monthEnd(y, mo).getUTCDate();
    return utc(y, mo, Math.min(date.getUTCDate(), last));
  };
  const end = p.through < p.from ? p.from : p.through;
  const complete = end.getTime() === p.to.getTime();
  if (p.preset === "this-month" || p.preset === "last-month") {
    const from = shift(p.from, -1);
    return { from, to: complete ? monthEnd(from.getUTCFullYear(), from.getUTCMonth()) : shift(end, -1) };
  }
  if (p.preset === "this-year") return { from: shift(p.from, -12), to: shift(end, -12) };
  // A custom range of whole calendar months compares with the same number of whole months before it.
  if (complete && p.from.getUTCDate() === 1 && addDays(p.to, 1).getUTCDate() === 1) {
    const months = (p.to.getUTCFullYear() - p.from.getUTCFullYear()) * 12 + p.to.getUTCMonth() - p.from.getUTCMonth() + 1;
    return { from: shift(p.from, -months), to: addDays(p.from, -1) };
  }
  const len = daysBetween(p.from, end);
  const to = addDays(p.from, -1);
  return { from: addDays(to, -len), to };
}

/** Every calendar day from `from` to `to` inclusive (empty if to < from). */
export function eachDay(from: Date, to: Date): Date[] {
  const n = daysBetween(from, to);
  return n < 0 ? [] : Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
}

/** Search params for a period, for links that keep the current filters. */
export function periodParams(p: ReportPeriod): Record<string, string> {
  return p.preset === "custom" ? { period: "custom", from: isoDate(p.from), to: isoDate(p.to) } : { period: p.preset };
}
