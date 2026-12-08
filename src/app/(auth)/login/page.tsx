import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { prisma } from "@/core/db";
import { getCurrentUser } from "@/core/auth/session";
import { LoginForm } from "@/components/forms/login-form";

export async function generateMetadata() {
  return { title: (await getTranslations("auth"))("signIn") };
}

export default async function LoginPage() {
  if ((await prisma.user.count()) === 0) redirect("/setup");
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("auth");
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">{t("welcome")}</h1>
      <LoginForm />
    </>
  );
}
