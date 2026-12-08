import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/core/db";
import { SetupForm } from "@/components/forms/setup-form";

export async function generateMetadata() {
  return { title: (await getTranslations("setup"))("title") };
}

export default async function SetupPage() {
  if ((await prisma.user.count()) > 0) redirect("/login");
  const t = await getTranslations("setup");
  return (
    <>
      <h1 className="mb-2 text-xl font-semibold">{t("title")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t("intro")}</p>
      <SetupForm />
    </>
  );
}
