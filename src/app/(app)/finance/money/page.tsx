import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/core/auth/session";
import { prisma } from "@/core/db";
import { PageHeader } from "@/components/layout/page-header";
import { MoneyMoveForm } from "@/components/finance/money-forms";

export async function generateMetadata() {
  return { title: (await getTranslations("money"))("title") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requirePermission("finance.manage");
  const { kind } = await searchParams;
  const [t, tn, cash] = await Promise.all([getTranslations("money"), getTranslations("nav"), prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } })]);
  const k = (["TRANSFER", "OPENING", "CAPITAL", "DRAWING"] as const).find((x) => x === kind);
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")} section={tn("finance")} back="/finance" />
      <MoneyMoveForm cashAccounts={cash.map((c) => ({ id: c.id, name: c.name }))} defaultKind={k} />
    </div>
  );
}
