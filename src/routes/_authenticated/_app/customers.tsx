import { createFileRoute } from "@tanstack/react-router";
import { PartyPage } from "@/components/ledger/PartyPage";
import { validatePartySearch } from "@/lib/party-search";

export const Route = createFileRoute("/_authenticated/_app/customers")({
  validateSearch: validatePartySearch,
  head: () => ({ meta: [
    { title: "Customers — ApnaHisab" },
    { name: "description", content: "Manage customer udhar, balances and payment history in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Customers — ApnaHisab" },
    { property: "og:description", content: "Manage customer udhar, balances and payment history in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CustomersPage,
});

function CustomersPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <PartyPage kind="customer" search={search} onSearch={(patch, opts) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: opts?.replace ?? true })} />;
}
