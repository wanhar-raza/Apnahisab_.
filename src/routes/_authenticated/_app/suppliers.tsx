import { createFileRoute } from "@tanstack/react-router";
import { PartyPage } from "@/components/ledger/PartyPage";
import { validatePartySearch } from "@/lib/party-search";

export const Route = createFileRoute("/_authenticated/_app/suppliers")({
  validateSearch: validatePartySearch,
  head: () => ({ meta: [
    { title: "Suppliers — ApnaHisab" },
    { name: "description", content: "Manage supplier payables, balances and payment history in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Suppliers — ApnaHisab" },
    { property: "og:description", content: "Manage supplier payables, balances and payment history in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: SuppliersPage,
});

function SuppliersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <PartyPage kind="supplier" search={search} onSearch={(patch, opts) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: opts?.replace ?? true })} />;
}
