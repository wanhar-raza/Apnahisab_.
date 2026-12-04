import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentBusiness } from "./current-business";
import { useT } from "./prefs";
import { cashBalance, summarizeParty, todayISO, type Adjustment, type Category, type DebtEntry, type Expense, type Income, type LedgerData, type Party, type PartySummary, type Payment } from "./ledger";

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
/** The backend returns at most 1000 rows per request, so read every page. */
async function all<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

const fetchers = {
  incomes: (b: string): Promise<Income[]> =>
    all((f, t) => supabase.from("income_entries").select("id,amount,entry_date,category_id,customer_id,description,status,due_date,created_at").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount), status: r.status === "pending" ? "pending" : "received" }))),
  expenses: (b: string): Promise<Expense[]> =>
    all((f, t) => supabase.from("expense_entries").select("id,amount,entry_date,category_id,supplier_id,description,status,due_date,receipt_url,created_at").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount), status: r.status === "unpaid" ? "unpaid" : "paid" }))),
  customerPayments: (b: string): Promise<Payment[]> =>
    all((f, t) => supabase.from("customer_payments").select("id,customer_id,amount,payment_date,note,created_at").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map(({ customer_id, ...r }) => ({ ...r, party_id: customer_id, amount: Number(r.amount) }))),
  supplierPayments: (b: string): Promise<Payment[]> =>
    all((f, t) => supabase.from("supplier_payments").select("id,supplier_id,amount,payment_date,note,created_at").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map(({ supplier_id, ...r }) => ({ ...r, party_id: supplier_id, amount: Number(r.amount) }))),
  adjustments: (b: string): Promise<Adjustment[]> =>
    all((f, t) => supabase.from("cash_adjustments").select("id,amount,adjustment_date,reason,created_at").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) }))),
  customers: (b: string): Promise<Party[]> =>
    all((f, t) => supabase.from("customers").select("id,name,phone,address,notes,opening_balance,created_at").eq("business_id", b).is("deleted_at", null).order("name").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, opening_balance: Number(r.opening_balance) }))),
  suppliers: (b: string): Promise<Party[]> =>
    all((f, t) => supabase.from("suppliers").select("id,name,phone,address,notes,opening_balance,created_at").eq("business_id", b).is("deleted_at", null).order("name").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, opening_balance: Number(r.opening_balance) }))),
  categories: (b: string): Promise<Category[]> =>
    all((f, t) => supabase.from("categories").select("id,kind,name,is_default,archived").eq("business_id", b).is("deleted_at", null).order("created_at").range(f, t))
      .then((rows) => rows.map((r) => ({ ...r, kind: r.kind === "expense" ? "expense" : "income" }))),
};

const EMPTY: never[] = [];
function usePart<T>(key: string, businessId: string, fn: (b: string) => Promise<T>) {
  return useQuery({ queryKey: ["ledger", businessId, key], queryFn: () => fn(businessId) });
}

/** Every record of the open business. Lists, balances and badges are all worked out from this one copy. */
export function useLedger() {
  const { business } = useCurrentBusiness();
  const b = business.id;
  const incomes = usePart("incomes", b, fetchers.incomes);
  const expenses = usePart("expenses", b, fetchers.expenses);
  const customerPayments = usePart("customerPayments", b, fetchers.customerPayments);
  const supplierPayments = usePart("supplierPayments", b, fetchers.supplierPayments);
  const adjustments = usePart("adjustments", b, fetchers.adjustments);
  const customers = usePart("customers", b, fetchers.customers);
  const suppliers = usePart("suppliers", b, fetchers.suppliers);
  const categories = usePart("categories", b, fetchers.categories);
  const parts = [incomes, expenses, customerPayments, supplierPayments, adjustments, customers, suppliers, categories];
  const data: LedgerData = useMemo(
    () => ({ incomes: incomes.data ?? EMPTY, expenses: expenses.data ?? EMPTY, customerPayments: customerPayments.data ?? EMPTY, supplierPayments: supplierPayments.data ?? EMPTY, adjustments: adjustments.data ?? EMPTY }),
    [incomes.data, expenses.data, customerPayments.data, supplierPayments.data, adjustments.data],
  );
  return {
    data,
    customers: customers.data ?? (EMPTY as Party[]),
    suppliers: suppliers.data ?? (EMPTY as Party[]),
    categories: categories.data ?? (EMPTY as Category[]),
    isLoading: parts.some((p) => p.isLoading),
    isError: parts.some((p) => p.isError),
    refetch: () => parts.forEach((p) => void p.refetch()),
  };
}

export type RecordTable = "income_entries" | "expense_entries" | "customer_payments" | "supplier_payments" | "cash_adjustments";

/** Save helpers: run a write, refresh every balance of this business, and show a toast. */
export function useLedgerActions() {
  const qc = useQueryClient();
  const t = useT();
  const { business } = useCurrentBusiness();
  return useMemo(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ["ledger", business.id] });
    const run = async (write: () => PromiseLike<{ error: { message: string } | null }>, success?: string): Promise<boolean> => {
      const { error } = await write();
      if (error) {
        console.error(error.message);
        toast.error(t("common.error"));
        return false;
      }
      await refresh();
      if (success) toast.success(success);
      return true;
    };
    const setDeleted = (table: RecordTable, id: string, at: string | null) =>
      // Every record table has the same id / deleted_at columns.
      supabase.from(table as "income_entries").update({ deleted_at: at }).eq("id", id).eq("business_id", business.id);
    /** Soft delete with a 5 second Undo. */
    const softDelete = async (table: RecordTable, id: string) => {
      const ok = await run(() => setDeleted(table, id, new Date().toISOString()));
      if (!ok) return;
      toast(t("ledger.deleted"), {
        duration: 5000,
        action: { label: t("ledger.undo"), onClick: () => void run(() => setDeleted(table, id, null), t("ledger.restored")) },
      });
    };
    return { businessId: business.id, refresh, run, softDelete };
  }, [qc, t, business.id]);
}


function groupBy<T>(list: T[], key: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (!k) continue;
    const arr = m.get(k);
    if (arr) arr.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/** Balance, overdue amount and badge for every customer or supplier of the open business. */
export function usePartySummaries(kind: "customer" | "supplier") {
  const ledger = useLedger();
  const { data, customers, suppliers } = ledger;
  const summaries = useMemo((): PartySummary[] => {
    const today = todayISO();
    const parties = kind === "customer" ? customers : suppliers;
    const entries: Map<string, DebtEntry[]> = kind === "customer"
      ? groupBy(data.incomes.filter((i) => i.status === "pending"), (i) => i.customer_id)
      : groupBy(data.expenses.filter((e) => e.status === "unpaid"), (e) => e.supplier_id);
    const pays = groupBy(kind === "customer" ? data.customerPayments : data.supplierPayments, (p) => p.party_id);
    return parties.map((p) => summarizeParty(p, entries.get(p.id) ?? [], pays.get(p.id) ?? [], today));
  }, [kind, data, customers, suppliers]);
  return { ...ledger, summaries };
}

export function useCash() {
  const { business } = useCurrentBusiness();
  const { data } = useLedger();
  return useMemo(() => cashBalance(Number(business.opening_cash), data), [business.opening_cash, data]);
}
