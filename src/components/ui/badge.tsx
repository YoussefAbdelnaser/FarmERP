import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium", {
  variants: {
    variant: {
      actual: "bg-accent text-accent-foreground",
      estimated: "bg-warning/20 text-foreground",
      projected: "bg-chart-3/20 text-foreground",
      muted: "bg-muted text-muted-foreground",
      danger: "bg-destructive/15 text-destructive",
    },
  },
  defaultVariants: { variant: "muted" },
});

export function Badge({ className, variant, ...props }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
