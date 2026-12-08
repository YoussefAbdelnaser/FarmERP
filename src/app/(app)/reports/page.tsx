import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("reports") };
}

export default async function Page() {
  await requirePermission("reports.view");
  return <ModulePlaceholder navKey="reports" phase={5} />;
}
