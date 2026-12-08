import { getTranslations } from "next-intl/server";
import { Construction } from "lucide-react";
import { Card } from "@/components/ui/card";

export async function ModulePlaceholder({ navKey, phase }: { navKey: string; phase: 2 | 3 | 4 | 5 }) {
  const [tn, tp] = await Promise.all([getTranslations("nav"), getTranslations("placeholder")]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">{tn(navKey)}</h1>
      <Card className="flex items-start gap-3 p-6">
        <Construction className="mt-0.5 size-5 text-muted-foreground" />
        <div className="flex flex-col gap-1">
          <span className="font-medium">{tp(`phase${phase}`)}</span>
          <span className="text-sm text-muted-foreground">{tp("body", { phase })}</span>
        </div>
      </Card>
    </div>
  );
}
