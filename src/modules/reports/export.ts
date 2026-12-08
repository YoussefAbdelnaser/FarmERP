import { d, type Decimal } from "@/core/money";
import { formatDate } from "@/core/dates";

/**
 * Report export framework: a report describes its tables once (columns with a kind, rows of values) and
 * gets Excel and CSV from them. Money columns are dropped entirely for users without
 * finance.view_amounts. Numbers are written as numbers with fixed formats (money 2 dp, kg 3 dp,
 * unit costs 4 dp); conversion from decimal.js happens only here, at the file boundary, after rounding.
 */

export type CellKind = "text" | "date" | "int" | "kg" | "money" | "cost" | "pct" | "ratio";
export type CellValue = string | number | Decimal | Date | null | undefined;

export interface Column {
  key: string;
  label: string;
  kind: CellKind;
  /** Hidden (and left out of files) without finance.view_amounts. Defaults to true for money and cost. */
  money?: boolean;
  width?: number;
}

export interface Table {
  key: string;
  title?: string;
  columns: Column[];
  rows: Record<string, CellValue>[];
  /** Indexes of rows shown bold (totals). */
  boldRows?: number[];
}

export interface SheetModel {
  name: string;
  tables: Table[];
}

export interface ExportHeader {
  farmName: string;
  reportName: string;
  /** e.g. "Period: 01/11/2026 – 30/11/2026 · Species: Buffalo". */
  filters: string;
  generatedLabel: string;
  generatedAt: Date;
}

const DP: Partial<Record<CellKind, number>> = { kg: 3, money: 2, cost: 4, pct: 2, ratio: 2, int: 0 };
const FORMAT: Partial<Record<CellKind, string>> = {
  int: "#,##0", kg: "#,##0.000", money: "#,##0.00", cost: "#,##0.0000", pct: "0.00", ratio: "#,##0.00", date: "dd/mm/yyyy",
};

export const isMoney = (c: Column) => c.money ?? (c.kind === "money" || c.kind === "cost");
export const visibleColumns = (cols: Column[], showMoney: boolean) => cols.filter((c) => showMoney || !isMoney(c));

function numeric(v: CellValue, kind: CellKind): number | null {
  if (v === null || v === undefined || v === "") return null;
  const dv = d(v as string | number | Decimal).toDecimalPlaces(DP[kind] ?? 4);
  return dv.isZero() ? 0 : dv.toNumber();
}

// Minimal structural types for write-excel-file (keeps this module free of the library's types).
export interface XCell { value: string | number | Date; type?: typeof String | typeof Number | typeof Date; format?: string; fontWeight?: "bold"; wrap?: boolean }
export type XRow = (XCell | null)[];
export interface XSheet { sheet: string; data: XRow[]; columns: { width: number }[]; rightToLeft: boolean; orientation: "landscape"; stickyRowsCount?: number }

function cell(v: CellValue, kind: CellKind, bold: boolean): XCell | null {
  const fw = bold ? { fontWeight: "bold" as const } : {};
  if (v === null || v === undefined || v === "") return null;
  if (kind === "text") return { value: String(v), type: String, ...fw };
  if (kind === "date") return v instanceof Date ? { value: v, type: Date, format: FORMAT.date, ...fw } : { value: String(v), type: String, ...fw };
  if (typeof v === "string" && Number.isNaN(Number(v))) return { value: v, type: String, ...fw }; // labels such as "Not recorded"
  const n = numeric(v, kind);
  return n === null ? null : { value: n, type: Number, format: FORMAT[kind], ...fw };
}

const text = (s: string, bold = false): XCell => ({ value: s, type: String, ...(bold ? { fontWeight: "bold" as const } : {}) });

/** Excel sheet names: at most 31 characters, none of []:*?/\ and unique within the workbook. */
export function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    const base = n.replace(/[[\]:*?/\\]/g, "-").slice(0, 31) || "Sheet";
    let name = base, i = 2;
    while (used.has(name.toLowerCase())) name = `${base.slice(0, 27)} (${i++})`;
    used.add(name.toLowerCase());
    return name;
  });
}

export function toWorkbook(sheets: SheetModel[], header: ExportHeader, opts: { showMoney: boolean; rtl: boolean }): XSheet[] {
  const names = sheetNames(sheets.map((s) => s.name));
  return sheets.map((s, si) => {
    const data: XRow[] = [
      [text(header.farmName, true)],
      [text(header.reportName, true)],
      [text(header.filters)],
      [text(`${header.generatedLabel}: ${formatDate(header.generatedAt)}`)],
    ];
    const widths: number[] = [];
    let sticky: number | undefined;
    for (const t of s.tables) {
      const cols = visibleColumns(t.columns, opts.showMoney);
      data.push([]);
      if (t.title) data.push([text(t.title, true)]);
      if (s.tables.length === 1 && sticky === undefined) sticky = data.length + 1;
      data.push(cols.map((c) => text(c.label, true)));
      t.rows.forEach((r, ri) => {
        const bold = t.boldRows?.includes(ri) ?? false;
        data.push(cols.map((c) => cell(r[c.key], c.kind, bold)));
      });
      cols.forEach((c, i) => { widths[i] = Math.max(widths[i] ?? 10, c.width ?? Math.min(40, Math.max(10, c.label.length + 2))); });
    }
    return { sheet: names[si], data, columns: widths.map((width) => ({ width })), rightToLeft: opts.rtl, orientation: "landscape", ...(sticky ? { stickyRowsCount: sticky } : {}) };
  });
}

/** Write the workbook to an .xlsx buffer (server only). */
export async function workbookBuffer(sheets: XSheet[]): Promise<Buffer> {
  const { default: writeExcelFile } = await import("write-excel-file/node");
  // XSheet follows the library's documented multi-sheet format; its own types are generic over file content.
  return writeExcelFile(sheets as unknown as Parameters<typeof writeExcelFile>[0], { fontFamily: "Calibri", fontSize: 11 }).toBuffer();
}

function csvValue(v: CellValue, kind: CellKind): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (v instanceof Date) s = formatDate(v);
  else if (kind === "text" || (typeof v === "string" && Number.isNaN(Number(v)))) s = String(v);
  else s = d(v as string | number | Decimal).toFixed(DP[kind] ?? 4);
  // Guard against spreadsheet formula injection from free text.
  if (/^[=+\-@\t\r]/.test(s) && kind === "text") s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One table as CSV, UTF-8 with BOM so Excel shows Arabic correctly. */
export function toCsv(t: Table, opts: { showMoney: boolean }): string {
  const cols = visibleColumns(t.columns, opts.showMoney);
  const lines = [cols.map((c) => csvValue(c.label, "text")).join(","), ...t.rows.map((r) => cols.map((c) => csvValue(r[c.key], c.kind)).join(","))];
  return `﻿${lines.join("\r\n")}\r\n`;
}
