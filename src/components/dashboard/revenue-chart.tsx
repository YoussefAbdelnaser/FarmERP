"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocale } from "next-intl";
import { formatMoney } from "@/lib/format";

export function RevenueChart({ data, labels }: { data: { month: string; revenue: number; expenses: number }[]; labels: { revenue: string; expenses: string } }) {
  const locale = useLocale();
  const rtl = locale === "ar";
  return (
    <div className="h-72 w-full" dir="ltr">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="month" reversed={rtl} tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
          <YAxis orientation={rtl ? "right" : "left"} tickLine={false} axisLine={false} fontSize={12} width={70}
            stroke="var(--muted-foreground)" tickFormatter={(v: number) => new Intl.NumberFormat("en", { notation: "compact" }).format(v)} />
          <Tooltip formatter={(v) => formatMoney(Number(v), locale)} contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6 }} />
          <Legend />
          <Bar dataKey="revenue" name={labels.revenue} fill="var(--chart-1)" radius={[3, 3, 0, 0]} />
          <Bar dataKey="expenses" name={labels.expenses} fill="var(--chart-2)" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
