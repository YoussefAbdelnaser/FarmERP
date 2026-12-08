"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocale } from "next-intl";

export function WeightChart({ data, label }: { data: { date: string; kg: number }[]; label: string }) {
  const rtl = useLocale() === "ar";
  return (
    <div className="h-64 w-full" dir="ltr">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" reversed={rtl} tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
          <YAxis orientation={rtl ? "right" : "left"} tickLine={false} axisLine={false} fontSize={12} width={48} domain={["dataMin - 20", "dataMax + 20"]} stroke="var(--muted-foreground)" />
          <Tooltip formatter={(v) => [`${v} kg`, label]} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6 }} />
          <Line isAnimationActive={false} type="monotone" dataKey="kg" name={label} stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
