import { validateListSearch, type ListSearch } from "./quick-add";

/** List filters plus the id of the customer or supplier being viewed. The detail view lives on the same route, so no new route file is needed. */
export type PartySearch = ListSearch & { id?: string | undefined };
export type PartyNav = (patch: PartySearch, opts?: { replace?: boolean }) => void;

export function validatePartySearch(s: Record<string, unknown>): PartySearch {
  const id = s["id"];
  return { ...validateListSearch(s), ...(typeof id === "string" && id !== "" ? { id } : {}) };
}
