import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("notifications") };
}

export default async function Page() {
  await requirePermission("dashboard.view");
  return <ModulePlaceholder navKey="notifications" phase={5} />;
}
