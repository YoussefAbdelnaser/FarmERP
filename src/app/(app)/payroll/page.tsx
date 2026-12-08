import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("payroll") };
}

export default async function Page() {
  await requirePermission("payroll.view");
  return <ModulePlaceholder navKey="payroll" phase={4} />;
}
