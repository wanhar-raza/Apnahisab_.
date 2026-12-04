import { createFileRoute } from "@tanstack/react-router";
import { EntryListPage } from "@/components/ledger/EntryListPage";
import { validateListSearch } from "@/lib/quick-add";

export const Route = createFileRoute("/_authenticated/_app/income")({
  validateSearch: validateListSearch,
  head: () => ({ meta: [{ title: "Income — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: IncomePage,
});

function IncomePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <EntryListPage kind="income" search={search} onSearch={(patch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true })} />;
}
