"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocale } from "next-intl";

/** dd/mm/yyyy from a UTC timestamp. */
const dmy = (ms: number) => new Date(ms).toISOString().slice(0, 10).split("-").reverse().join("/");

/**
 * Weight over time. The date axis is to scale, so a long gap between weigh-ins takes more room than a short one.
 * Mirrored in Arabic like the other charts.
 */
export function WeightChart({ data, label, unit }: { data: { date: string; kg: number }[]; label: string; unit: string }) {
  const rtl = useLocale() === "ar";
  const points = data.map((p) => ({ t: Date.parse(`${p.date}T00:00:00Z`), kg: p.kg }));
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer>
        <LineChart data={points} margin={{ top: 8, right: 16, left: 16, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} ticks={points.map((p) => p.t)}
            tickFormatter={(v: number) => dmy(v).slice(0, 5)} reversed={rtl} tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
          <YAxis orientation={rtl ? "right" : "left"} tickLine={false} axisLine={false} fontSize={12} width={48} domain={["dataMin - 20", "dataMax + 20"]} stroke="var(--muted-foreground)" />
          <Tooltip labelFormatter={(v) => dmy(Number(v))} formatter={(v) => [`${v} ${unit}`, label]} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6 }} />
          <Line isAnimationActive={false} type="linear" dataKey="kg" name={label} stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
