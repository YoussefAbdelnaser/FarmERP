import { z } from "zod";
import { parseDate } from "@/core/dates";

/** DD/MM/YYYY or YYYY-MM-DD -> Date (UTC midnight). */
export const zDate = z.union([z.string(), z.date()]).transform((v, ctx) => {
  if (v instanceof Date) return v;
  const parsed = parseDate(v);
  if (!parsed) {
    ctx.addIssue({ code: "custom", message: "invalid_date" });
    return z.NEVER;
  }
  return parsed;
});

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> 0-9; Arabic decimal/thousands separators -> "." / removed. */
export const normalizeDigits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[٬،]/g, ",");

/** Whole number from a string or number (accepts Arabic digits). Empty / null -> undefined. */
export const zInt = (opts: { min?: number; max?: number } = {}) =>
  z.union([z.string(), z.number(), z.null()]).optional().transform((v, ctx) => {
    if (v === null || v === undefined) return undefined;
    const s = normalizeDigits(String(v)).trim();
    if (!s) return undefined;
    if (!/^-?\d+$/.test(s)) { ctx.addIssue({ code: "custom", message: "invalid_whole_number" }); return z.NEVER; }
    const n = Number(s);
    if (opts.min !== undefined && n < opts.min) { ctx.addIssue({ code: "custom", message: `must_be_at_least_${opts.min}` }); return z.NEVER; }
    if (opts.max !== undefined && n > opts.max) { ctx.addIssue({ code: "custom", message: `must_be_at_most_${opts.max}` }); return z.NEVER; }
    return n;
  });

/** Decimal as a string with at most `dp` decimals, optionally positive only. */
export const zDecimal = (opts: { dp?: number; positive?: boolean; min0?: boolean } = {}) =>
  z.union([z.string(), z.number()]).transform((v, ctx) => {
    const s = normalizeDigits(String(v)).trim().replace(/,/g, "");
    const re = new RegExp(`^-?\\d+(\\.\\d{1,${opts.dp ?? 4}})?$`);
    if (!re.test(s)) {
      ctx.addIssue({ code: "custom", message: "invalid_number" });
      return z.NEVER;
    }
    const n = Number(s);
    if (opts.positive && !(n > 0)) { ctx.addIssue({ code: "custom", message: "must_be_positive" }); return z.NEVER; }
    if (opts.min0 && n < 0) { ctx.addIssue({ code: "custom", message: "must_not_be_negative" }); return z.NEVER; }
    return s;
  });

export const zId = z.string().uuid();
export const zOptText = (max = 500) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));
