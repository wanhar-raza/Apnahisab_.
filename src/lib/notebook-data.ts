import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useCurrentBusiness } from "./current-business";
import { NOTEBOOK_TYPES, type NotebookDraft, type NotebookField, type NotebookType } from "./notebook";

export type NotebookRow = Omit<Tables<"notebook_entries">, "amount" | "entry_type" | "status"> & {
  amount: number | null;
  entry_type: NotebookType | null;
  status: "draft" | "saved";
};

async function fetchNotebookEntries(businessId: string): Promise<NotebookRow[]> {
  const rows: NotebookRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("notebook_entries")
      .select("*")
      .eq("business_id", businessId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    if (error) throw error;
    rows.push(
      ...(data ?? []).map((row) => ({
        ...row,
        amount: row.amount === null ? null : Number(row.amount),
        entry_type: NOTEBOOK_TYPES.includes(row.entry_type as NotebookType)
          ? (row.entry_type as NotebookType)
          : null,
        status: row.status === "saved" ? ("saved" as const) : ("draft" as const),
      })),
    );
    if (!data || data.length < 1000) return rows;
  }
}

/** Notebook records belong to the open business and use the same cache lifetime as ledger queries. */
export function useNotebookEntries() {
  const { business } = useCurrentBusiness();
  const queryClient = useQueryClient();
  const queryKey = ["notebook", business.id] as const;
  const query = useQuery({ queryKey, queryFn: () => fetchNotebookEntries(business.id) });
  return {
    ...query,
    entries: query.data ?? [],
    refresh: () => queryClient.invalidateQueries({ queryKey }),
  };
}

export function draftFromRow(row: NotebookRow): NotebookDraft {
  const uncertain = new Set<NotebookField>();
  if (!row.entry_type) uncertain.add("type");
  if (row.amount === null) uncertain.add("amount");
  if (!row.customer_name && (row.entry_type === "udhar_diya" || row.entry_type === "paisa_mila")) {
    uncertain.add("customer_name");
  }
  return {
    id: row.id,
    customer_name: row.customer_name ?? "",
    customer_id: row.customer_id,
    amount: row.amount === null ? "" : String(row.amount),
    type: row.entry_type ?? "sale",
    date: row.entry_date,
    due_date: row.due_date ?? "",
    note: row.note ?? "",
    uncertain_fields: [...uncertain],
  };
}
