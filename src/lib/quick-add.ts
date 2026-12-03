import { useEffect } from "react";

// "Add income" / "Add expense" shortcuts ask the list screen to open its form, whether or not it is already showing.
export type QuickAdd = "income" | "expense";
let pending: QuickAdd | null = null;
const listeners = new Set<() => void>();

export function requestQuickAdd(kind: QuickAdd) {
  pending = kind;
  listeners.forEach((l) => l());
}
export function quickAddFor(path: string): QuickAdd | null {
  return path === "/income" ? "income" : path === "/expenses" ? "expense" : null;
}
export function useQuickAdd(kind: QuickAdd, open: () => void) {
  useEffect(() => {
    const check = () => {
      if (pending !== kind) return;
      pending = null;
      open();
    };
    check();
    listeners.add(check);
    return () => void listeners.delete(check);
  }, [kind, open]);
}

/** Search-bar state the list screens keep in the address bar. */
export type ListSearch = { q?: string | undefined; status?: string | undefined; cat?: string | undefined; from?: string | undefined; to?: string | undefined; page?: number | undefined; filter?: string | undefined; sort?: string | undefined; tab?: string | undefined };
export function validateListSearch(s: Record<string, unknown>): ListSearch {
  const str = (k: string) => (typeof s[k] === "string" && s[k] !== "" ? { [k]: s[k] } : {});
  const page = Number(s["page"]);
  return { ...str("q"), ...str("status"), ...str("cat"), ...str("from"), ...str("to"), ...str("filter"), ...str("sort"), ...str("tab"), ...(Number.isInteger(page) && page > 1 ? { page } : {}) };
}
