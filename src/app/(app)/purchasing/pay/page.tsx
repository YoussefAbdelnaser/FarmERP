import { redirect } from "next/navigation";

/** The old pay-supplier page now lives in Expenses and finance, which handles both directions. */
export default async function Page({ searchParams }: { searchParams: Promise<{ supplier?: string }> }) {
  const { supplier } = await searchParams;
  redirect(`/finance/payments/new?direction=OUT${supplier ? `&party=${encodeURIComponent(supplier)}` : ""}`);
}
