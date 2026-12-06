import { createFileRoute } from "@tanstack/react-router";
import { PartyPage } from "@/components/ledger/PartyPage";
import { validatePartySearch } from "@/lib/party-search";

export const Route = createFileRoute("/_authenticated/_app/suppliers")({
  validateSearch: validatePartySearch,
  head: () => ({ meta: [{ title: "Suppliers — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: SuppliersPage,
});

function SuppliersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <PartyPage kind="supplier" search={search} onSearch={(patch, opts) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: opts?.replace ?? true })} />;
}
