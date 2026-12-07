import { createFileRoute } from "@tanstack/react-router";
import { EntryListPage } from "@/components/ledger/EntryListPage";
import { validateListSearch } from "@/lib/quick-add";

export const Route = createFileRoute("/_authenticated/_app/income")({
  validateSearch: validateListSearch,
  head: () => ({ meta: [
    { title: "Income — ApnaHisab" },
    { name: "description", content: "Manage income, received payments and pending customer udhar in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Income — ApnaHisab" },
    { property: "og:description", content: "Manage income, received payments and pending customer udhar in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: IncomePage,
});

function IncomePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <EntryListPage kind="income" search={search} onSearch={(patch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true })} />;
}
