/** Business dates are calendar dates in Africa/Cairo, stored as DATE (UTC midnight). */

/** Parse DD/MM/YYYY or YYYY-MM-DD into a UTC-midnight Date. Returns null if invalid. */
export function parseDate(input: string): Date | null {
  const s = input.trim();
  let y: number, m: number, day: number;
  let match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (match) {
    day = Number(match[1]); m = Number(match[2]); y = Number(match[3]);
  } else if ((match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) {
    y = Number(match[1]); m = Number(match[2]); day = Number(match[3]);
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, day));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== day) return null;
  return dt;
}

/** Format a date as DD/MM/YYYY. */
export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "";
  const dt = typeof date === "string" ? new Date(date) : date;
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${dt.getUTCFullYear()}`;
}

/** ISO date string (YYYY-MM-DD) for a Date. */
export const isoDate = (dt: Date) => dt.toISOString().slice(0, 10);

/** Whole days between two calendar dates (b - a). */
export function daysBetween(a: Date, b: Date): number {
  const ms = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate()) -
    Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  return Math.round(ms / 86_400_000);
}

/** Today's date in Africa/Cairo as a UTC-midnight Date. */
export function todayCairo(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parseDate(parts)!;
}
