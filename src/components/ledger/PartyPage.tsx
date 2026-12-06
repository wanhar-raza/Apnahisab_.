import type { PartyNav, PartySearch } from "@/lib/party-search";
import type { PartyKind } from "./PartyForms";
import { PartyDetail } from "./PartyDetail";
import { PartyListPage } from "./PartyListPage";

/** Customers and Suppliers: the list, or one person's ledger when the address has ?id=. */
export function PartyPage({ kind, search, onSearch }: { kind: PartyKind; search: PartySearch; onSearch: PartyNav }) {
  if (search.id) {
    const tab = search.tab === "info" ? "info" : "ledger";
    return (
      <PartyDetail
        kind={kind}
        id={search.id}
        tab={tab}
        onTab={(next) => onSearch({ tab: next === "ledger" ? undefined : next })}
        onBack={() => onSearch({ id: undefined, tab: undefined }, { replace: false })}
      />
    );
  }
  return <PartyListPage kind={kind} search={search} onSearch={onSearch} onOpen={(id) => onSearch({ id }, { replace: false })} />;
}
