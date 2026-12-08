import { PartyPage } from "@/components/finance/party-page";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PartyPage id={(await params).id} kind="customer" />;
}
