"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocale } from "next-intl";
import type { DailyPoint } from "@/core/calc/feed-charts";

/**
 * Feed report charts. One colour for the data, grey for the plan; no legend for a single series.
 * Charts are drawn left-to-right and mirrored in Arabic (time runs right to left, the value axis sits on
 * the right), the same as the other charts in the app.
 */

const tag = (locale: string) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG");
const tooltipStyle = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 };
const axis = { tickLine: false, axisLine: false, fontSize: 12, stroke: "var(--muted-foreground)" } as const;

function useFormat(dp: number) {
  const locale = useLocale();
  const nf = new Intl.NumberFormat(tag(locale), { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const tick = new Intl.NumberFormat(tag(locale), { maximumFractionDigits: 1 });
  const rtl = locale === "ar";
  return {
    rtl,
    /** Exact value, for tooltips. */
    fmt: (v: unknown) => (typeof v === "number" ? nf.format(v) : "—"),
    /** Rounded value, for axis ticks. */
    tickFmt: (v: number) => tick.format(v),
    /** Names drawn inside the chart keep their own reading order (e.g. "علف مركز 16%"). */
    label: (v: unknown) => (rtl ? `\u2067${String(v)}\u2069` : String(v)),
  };
}

/** dd/mm/yyyy from yyyy-mm-dd. */
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function DailyFeedChart({ data, labels }: {
  data: DailyPoint[];
  labels: { actual: string; planned: string; unit: string };
}) {
  const { rtl, fmt, tickFmt } = useFormat(2);
  const hasPlan = data.some((p) => p.planned !== null);
  return (
    <div className="h-56 w-full print:h-48" dir="ltr" role="img" aria-label={labels.actual}>
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" reversed={rtl} {...axis} minTickGap={24} tickFormatter={(v: string) => dmy(v).slice(0, 5)} />
          <YAxis orientation={rtl ? "right" : "left"} {...axis} width={40} domain={[0, "auto"]} tickFormatter={tickFmt} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelFormatter={(v) => dmy(String(v))}
            formatter={(v, name) => [`${fmt(v)} ${labels.unit}`, name]}
          />
          {hasPlan && (
            <Line isAnimationActive={false} type="stepAfter" dataKey="planned" name={labels.planned}
              stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} connectNulls={false} />
          )}
          <Line isAnimationActive={false} type="linear" dataKey="kg" name={labels.actual}
            stroke="var(--chart-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} connectNulls={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RankedBarChart({ data, label, unit, dp }: {
  data: { name: string; value: number }[];
  label: string;
  unit: string;
  dp: number;
}) {
  const { rtl, fmt, tickFmt, label: name } = useFormat(dp);
  const height = data.length * 30 + 32;
  return (
    <div className="w-full" style={{ height }} dir="ltr" role="img" aria-label={label}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 16, bottom: 0 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis type="number" reversed={rtl} {...axis} tickFormatter={tickFmt} />
          <YAxis type="category" dataKey="name" orientation={rtl ? "right" : "left"} {...axis} width={140} interval={0} tickFormatter={name} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={tooltipStyle}
            labelFormatter={name}
            formatter={(v) => [`${fmt(v)} ${unit}`, label]}
          />
          <Bar isAnimationActive={false} dataKey="value" name={label} fill="var(--chart-1)"
            radius={rtl ? [4, 0, 0, 4] : [0, 4, 4, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
