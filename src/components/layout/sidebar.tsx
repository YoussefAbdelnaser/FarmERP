"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, Sprout, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { NAV_GROUPS } from "./nav";

export function Sidebar({ allowed, farmName }: { allowed: string[]; farmName: string }) {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const allowedSet = new Set(allowed);

  const nav = (
    <nav className="flex flex-col gap-5 p-3">
      {NAV_GROUPS.map((g) => {
        const items = g.items.filter((i) => allowedSet.has(i.permission));
        if (items.length === 0) return null;
        return (
          <div key={g.key} className="flex flex-col gap-0.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t(g.key)}</div>
            {items.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors",
                    active ? "bg-accent font-medium text-accent-foreground" : "text-foreground/80 hover:bg-muted",
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  {t(item.key)}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex h-14 items-center gap-2 border-b px-4">
      <Sprout className="size-5 text-primary" />
      <span className="truncate text-sm font-semibold">{farmName}</span>
    </div>
  );

  return (
    <>
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label={tc("openMenu")} onClick={() => setOpen(true)}>
        <Menu />
      </Button>
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-60 border-e bg-sidebar lg:block print:!hidden">
        {brand}
        <div className="h-[calc(100%-3.5rem)] overflow-y-auto">{nav}</div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 start-0 w-64 overflow-y-auto border-e bg-sidebar">
            <div className="flex items-center justify-between pe-2">
              {brand}
              <Button variant="ghost" size="icon" aria-label={tc("closeMenu")} onClick={() => setOpen(false)}><X /></Button>
            </div>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
