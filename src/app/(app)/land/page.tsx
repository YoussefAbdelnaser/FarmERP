import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("land") };
}

export default async function Page() {
  await requirePermission("land.view");
  return <ModulePlaceholder navKey="land" phase={4} />;
}
