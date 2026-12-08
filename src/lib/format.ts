import { d, type DecimalInput } from "@/core/money";

/** Numbers always use Latin digits (also in Arabic) so figures read the same as on invoices. */
const tag = (locale: string) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG");

export function formatMoney(value: DecimalInput | null | undefined, locale = "en", decimals = 2): string {
  if (value === null || value === undefined) return "—";
  const dv = d(value);
  const n = dv.isZero() ? 0 : dv.toNumber(); // avoid "-0.00"
  const s = new Intl.NumberFormat(tag(locale), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
  return locale === "ar" ? `${s} ج.م` : `EGP ${s}`;
}

export function formatNumber(value: DecimalInput | null | undefined, locale = "en", decimals = 0): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(tag(locale), { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(d(value).toNumber());
}

export { formatDate } from "@/core/dates";
