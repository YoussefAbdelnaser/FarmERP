import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("veterinary") };
}

export default async function Page() {
  await requirePermission("veterinary.view");
  return <ModulePlaceholder navKey="veterinary" phase={4} />;
}
