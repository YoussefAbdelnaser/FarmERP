import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function KpiCard({
  label, value, basis, basisLabel, tone,
}: { label: string; value: string; basis?: "actual" | "estimated" | "projected"; basisLabel?: string; tone?: "positive" | "negative" }) {
  return (
    <Card className="flex flex-col gap-2 p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        {basis && basisLabel && <Badge variant={basis}>{basisLabel}</Badge>}
      </div>
      <span
        className={cn("text-xl font-semibold tabular-nums", tone === "negative" && "text-destructive", tone === "positive" && "text-success")}
        dir="ltr"
        style={{ unicodeBidi: "plaintext" }}
      >
        {value}
      </span>
    </Card>
  );
}
