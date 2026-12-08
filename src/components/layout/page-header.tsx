import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function PageHeader({ title, section, back, actions }: { title: string; section?: string; back?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex flex-col gap-0.5">
        {section && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            {back ? (
              <Link href={back} className="inline-flex items-center gap-1 hover:text-foreground">
                <ChevronLeft className="size-4 rtl:rotate-180" />
                {section}
              </Link>
            ) : section}
          </p>
        )}
        <h1 className="text-xl font-semibold">{title}</h1>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className="p-8 text-center text-sm text-muted-foreground">{children}</div>;
}
