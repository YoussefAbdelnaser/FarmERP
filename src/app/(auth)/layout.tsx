import { Sprout } from "lucide-react";
import { LocaleSwitch } from "@/components/layout/locale-switch";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-end gap-1 p-3">
        <LocaleSwitch />
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:pt-16">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2 text-primary"><Sprout className="size-6" /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
