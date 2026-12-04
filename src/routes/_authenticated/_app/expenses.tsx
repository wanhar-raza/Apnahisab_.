import { createFileRoute } from "@tanstack/react-router";
import { EntryListPage } from "@/components/ledger/EntryListPage";
import { validateListSearch } from "@/lib/quick-add";

export const Route = createFileRoute("/_authenticated/_app/expenses")({
  validateSearch: validateListSearch,
  head: () => ({ meta: [{ title: "Expenses — ApnaHisab" }, { name: "robots", content: "noindex" }] }),
  component: ExpensesPage,
});

function ExpensesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <EntryListPage kind="expense" search={search} onSearch={(patch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true })} />;
}
