import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { prisma } from "@/core/db";
import { requireUser } from "@/core/auth/session";
import { logout } from "@/app/actions/auth";
import { Sidebar } from "@/components/layout/sidebar";
import { LocaleSwitch } from "@/components/layout/locale-switch";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const farm = await prisma.farm.findFirst({ select: { name: true } });
  const t = await getTranslations("common");
  return (
    <div className="min-h-screen">
      <div className="lg:ps-60 print:ps-0">
        <header className="sticky top-0 z-20 flex h-14 print:hidden items-center gap-2 border-b bg-background px-4">
          <Sidebar allowed={[...user.permissions]} farmName={farm?.name ?? "Farm"} />
          <div className="flex-1" />
          <span className="hidden text-sm text-muted-foreground sm:inline">{user.name}</span>
          <LocaleSwitch />
          <ThemeToggle />
          <form action={logout}>
            <Button variant="ghost" size="icon" type="submit" aria-label={t("signOut")} title={t("signOut")}><LogOut /></Button>
          </form>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 lg:p-6 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
