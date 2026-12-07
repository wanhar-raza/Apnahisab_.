import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Download, Pencil, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EntryForm, type EntryKind } from "@/components/ledger/EntryForm";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, Pager, StatusPill, SummaryStrip, Toolbar } from "@/components/ledger/ui";
import { useIsMobile } from "@/hooks/use-mobile";
import { useCurrentBusiness } from "@/lib/current-business";
import { downloadCSV } from "@/lib/csv";
import { formatDate, periodRange } from "@/lib/dates";
import { parseAmount } from "@/lib/format";
import { todayISO, type Adjustment, type Expense, type Income, type Payment } from "@/lib/ledger";
import { useLedger, useLedgerActions, type RecordTable } from "@/lib/ledger-data";
import { usePrefs } from "@/lib/prefs";
import { validateListSearch, type ListSearch } from "@/lib/quick-add";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/transactions")({
  validateSearch: validateTransactionSearch,
  head: () => ({ meta: [
    { title: "Transactions — ApnaHisab" },
    { name: "description", content: "Review every income, expense, payment and cash adjustment in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Transactions — ApnaHisab" },
    { property: "og:description", content: "Review every income, expense, payment and cash adjustment in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: TransactionsPage,
});

const PAGE_SIZE = 20;
const PERIODS = ["today", "week", "month", "year", "all"] as const;
const TYPES = ["income", "expense", "customerPayment", "supplierPayment", "adjustment"] as const;
type TransactionKind = (typeof TYPES)[number];
type TransactionSearch = ListSearch & { party?: string | undefined; min?: string | undefined; max?: string | undefined };
type RawRecord = Income | Expense | Payment | Adjustment;
type TransactionRow = {
  key: string;
  kind: TransactionKind;
  table: RecordTable;
  raw: RawRecord;
  date: string;
  createdAt: string;
  description: string;
  partyId: string | null;
  partyName: string;
  partyKind: "customer" | "supplier" | null;
  categoryId: string | null;
  categoryName: string;
  amount: number;
  incoming: boolean;
  status: "pending" | "unpaid" | null;
  dueDate: string | null;
  receipt: string | null;
};

function validateTransactionSearch(input: Record<string, unknown>): TransactionSearch {
  const str = (key: "party" | "min" | "max") => typeof input[key] === "string" && input[key] !== "" ? { [key]: input[key] } : {};
  return { ...validateListSearch(input), ...str("party"), ...str("min"), ...str("max") };
}

function TransactionsPage() {
  const { t, lang, dir } = usePrefs();
  const { business } = useCurrentBusiness();
  const ledger = useLedger();
  const actions = useLedgerActions();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const isMobile = useIsMobile();
  const [selected, setSelected] = useState<TransactionRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState<Income | Expense | null>(null);
  const [editKind, setEditKind] = useState<EntryKind>("income");

  useEffect(() => {
    setSelected(null);
    setDeleting(false);
    setEditing(null);
  }, [business.id]);

  const setSearch = (patch: TransactionSearch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
  const filter = (patch: TransactionSearch) => setSearch({ ...patch, page: undefined });
  const period = PERIODS.find((p) => p === search.filter) ?? "all";
  const type = TYPES.find((x) => x === search.status);
  const min = amountBound(search.min);
  const max = amountBound(search.max);

  const allRows = useMemo(() => {
    const customers = new Map(ledger.customers.map((p) => [p.id, p]));
    const suppliers = new Map(ledger.suppliers.map((p) => [p.id, p]));
    const categories = new Map(ledger.categories.map((c) => [c.id, c.name]));
    const typeName = (kind: TransactionKind) => t(`transactions.types.${kind}`);
    const rows: TransactionRow[] = [
      ...ledger.data.incomes.map((raw): TransactionRow => {
        const party = raw.customer_id ? customers.get(raw.customer_id) : undefined;
        return {
          key: `income-${raw.id}`, kind: "income", table: "income_entries", raw, date: raw.entry_date, createdAt: raw.created_at,
          description: raw.description || party?.name || typeName("income"), partyId: raw.customer_id, partyName: party?.name ?? "", partyKind: "customer",
          categoryId: raw.category_id, categoryName: (raw.category_id && categories.get(raw.category_id)) || "", amount: raw.amount, incoming: true,
          status: raw.status === "pending" ? "pending" : null, dueDate: raw.due_date, receipt: null,
        };
      }),
      ...ledger.data.expenses.map((raw): TransactionRow => {
        const party = raw.supplier_id ? suppliers.get(raw.supplier_id) : undefined;
        return {
          key: `expense-${raw.id}`, kind: "expense", table: "expense_entries", raw, date: raw.entry_date, createdAt: raw.created_at,
          description: raw.description || party?.name || typeName("expense"), partyId: raw.supplier_id, partyName: party?.name ?? "", partyKind: "supplier",
          categoryId: raw.category_id, categoryName: (raw.category_id && categories.get(raw.category_id)) || "", amount: raw.amount, incoming: false,
          status: raw.status === "unpaid" ? "unpaid" : null, dueDate: raw.due_date, receipt: raw.receipt_url,
        };
      }),
      ...ledger.data.customerPayments.map((raw): TransactionRow => {
        const party = customers.get(raw.party_id);
        return {
          key: `customer-payment-${raw.id}`, kind: "customerPayment", table: "customer_payments", raw, date: raw.payment_date, createdAt: raw.created_at,
          description: raw.note || party?.name || typeName("customerPayment"), partyId: raw.party_id, partyName: party?.name ?? "", partyKind: "customer",
          categoryId: null, categoryName: "", amount: raw.amount, incoming: true, status: null, dueDate: null, receipt: null,
        };
      }),
      ...ledger.data.supplierPayments.map((raw): TransactionRow => {
        const party = suppliers.get(raw.party_id);
        return {
          key: `supplier-payment-${raw.id}`, kind: "supplierPayment", table: "supplier_payments", raw, date: raw.payment_date, createdAt: raw.created_at,
          description: raw.note || party?.name || typeName("supplierPayment"), partyId: raw.party_id, partyName: party?.name ?? "", partyKind: "supplier",
          categoryId: null, categoryName: "", amount: raw.amount, incoming: false, status: null, dueDate: null, receipt: null,
        };
      }),
      ...ledger.data.adjustments.map((raw): TransactionRow => ({
        key: `adjustment-${raw.id}`, kind: "adjustment", table: "cash_adjustments", raw, date: raw.adjustment_date, createdAt: raw.created_at,
        description: raw.reason, partyId: null, partyName: "", partyKind: null, categoryId: null, categoryName: "", amount: Math.abs(raw.amount), incoming: raw.amount >= 0,
        status: null, dueDate: null, receipt: null,
      })),
    ];
    return rows.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.key.localeCompare(a.key));
  }, [ledger.data, ledger.customers, ledger.suppliers, ledger.categories, t]);

  const rows = useMemo(() => {
    const range = period === "all" ? null : periodRange(period, todayISO());
    const q = (search.q ?? "").trim().toLocaleLowerCase();
    return allRows.filter((row) =>
      (!range || (row.date >= range.from && row.date <= range.to)) &&
      (!type || row.kind === type) &&
      (!search.party || `${row.partyKind}:${row.partyId}` === search.party) &&
      (!search.cat || row.categoryId === search.cat) &&
      (min === null || row.amount >= min) &&
      (max === null || row.amount <= max) &&
      (!q || `${row.description} ${row.partyName}`.toLocaleLowerCase().includes(q)),
    );
  }, [allRows, period, type, search.party, search.cat, search.q, min, max]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(search.page ?? 1, 1), pages);
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const moneyIn = rows.filter((r) => r.incoming).reduce((sum, r) => sum + Math.round(r.amount * 100), 0) / 100;
  const moneyOut = rows.filter((r) => !r.incoming).reduce((sum, r) => sum + Math.round(r.amount * 100), 0) / 100;
  const selectedParty = selected?.partyId ? [...ledger.customers, ...ledger.suppliers].find((p) => p.id === selected.partyId) : undefined;

  const history = useQuery({
    queryKey: ["transaction-history", business.id, selected?.table, selected?.raw.id],
    enabled: !!selected,
    queryFn: async () => {
      if (!selected) return [];
      const { data, error } = await supabase.from("audit_logs").select("id,action,created_at").eq("business_id", business.id).eq("table_name", selected.table).eq("record_id", selected.raw.id).is("deleted_at", null).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const exportCsv = () => downloadCSV(`transactions-${todayISO()}.csv`, [
    [t("ledger.date"), t("ledger.type"), t("ledger.description"), t("transactions.party"), t("ledger.category"), t("ledger.status"), t("ledger.amount")],
    ...rows.map((row) => [row.date, t(`transactions.types.${row.kind}`), row.description, row.partyName, row.categoryName, row.status ? t(row.status === "pending" ? "income.pending" : "expense.unpaid") : "", row.incoming ? row.amount : -row.amount]),
  ]);

  const openEdit = (row: TransactionRow) => {
    if (row.kind !== "income" && row.kind !== "expense") return;
    setEditKind(row.kind);
    setEditing(row.raw as Income | Expense);
    setSelected(null);
  };

  const openReceipt = async (path: string) => {
    const tab = window.open("", "_blank");
    const { data, error } = await supabase.storage.from("business-files").createSignedUrl(path, 60);
    if (error || !data?.signedUrl) {
      tab?.close();
      toast.error(t("expense.receiptOpenFailed"));
      return;
    }
    if (tab) { tab.opener = null; tab.location.href = data.signedUrl; }
    else window.location.assign(data.signedUrl);
  };

  const clearFilters = () => setSearch({ q: undefined, status: undefined, cat: undefined, filter: undefined, page: undefined, party: undefined, min: undefined, max: undefined });
  const statusPill = (row: TransactionRow) => row.status && <StatusPill tone="amber">{t(row.status === "pending" ? "income.pending" : "expense.unpaid")}</StatusPill>;
  const typePill = (row: TransactionRow) => <StatusPill tone={row.kind === "adjustment" ? "blue" : row.incoming ? "green" : "red"}>{t(`transactions.types.${row.kind}`)}</StatusPill>;

  return (
    <div className="animate-fade-up space-y-4">
      <h2 className="sr-only">{t("transactions.title")}</h2>
      <Toolbar hint={t("transactions.sub")}>
        <Btn onClick={exportCsv} disabled={rows.length === 0}><Download className="size-4" />{t("ledger.exportCsv")}</Btn>
      </Toolbar>

      {ledger.isLoading ? <ListSkeleton rows={8} /> : ledger.isError ? <LoadError onRetry={ledger.refetch} /> : allRows.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title={t("transactions.emptyTitle")} text={t("transactions.emptyText")} />
      ) : (
        <>
          <SummaryStrip items={[
            { label: t("transactions.totalRecords"), value: new Intl.NumberFormat(lang === "ur" ? "ur-PK" : "en-GB").format(rows.length) },
            { label: t("transactions.moneyIn"), value: <Money value={moneyIn} />, tone: "text-income" },
            { label: t("transactions.moneyOut"), value: <Money value={moneyOut} />, tone: "text-expense" },
          ]} />

          <div className="space-y-3 print:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              {PERIODS.map((p) => <Chip key={p} active={period === p} onClick={() => filter({ filter: p === "all" ? undefined : p })}>{t(`ledger.period.${p}`)}</Chip>)}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              <Chip active={!type} onClick={() => filter({ status: undefined })}>{t("ledger.all")}</Chip>
              {TYPES.map((kind) => <Chip key={kind} active={type === kind} onClick={() => filter({ status: kind })}>{t(`transactions.types.${kind}`)}</Chip>)}
            </div>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute start-3.5 top-3.5 size-4 text-muted-foreground" />
              <input type="search" aria-label={t("ledger.search")} placeholder={t("transactions.searchPh")} value={search.q ?? ""} maxLength={80} onChange={(e) => filter({ q: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card pe-3 ps-10 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25" />
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <select aria-label={t("transactions.party")} value={search.party ?? ""} onChange={(e) => filter({ party: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25">
                <option value="">{t("transactions.allParties")}</option>
                <optgroup label={t("transactions.customers")}>{ledger.customers.map((p) => <option key={p.id} value={`customer:${p.id}`}>{p.name}</option>)}</optgroup>
                <optgroup label={t("transactions.suppliers")}>{ledger.suppliers.map((p) => <option key={p.id} value={`supplier:${p.id}`}>{p.name}</option>)}</optgroup>
              </select>
              <select aria-label={t("ledger.category")} value={search.cat ?? ""} onChange={(e) => filter({ cat: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25">
                <option value="">{t("ledger.allCategories")}</option>
                {ledger.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input dir="ltr" inputMode="decimal" aria-label={t("transactions.minAmount")} placeholder={t("transactions.minAmount")} value={search.min ?? ""} maxLength={12} onChange={(e) => filter({ min: e.target.value.replace(/[^\d.]/g, "") || undefined })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25" />
              <input dir="ltr" inputMode="decimal" aria-label={t("transactions.maxAmount")} placeholder={t("transactions.maxAmount")} value={search.max ?? ""} maxLength={12} onChange={(e) => filter({ max: e.target.value.replace(/[^\d.]/g, "") || undefined })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25" />
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={Search} title={t("ledger.noMatch")} text={t("ledger.noMatchSub")} action={<Btn onClick={clearFilters}>{t("ledger.clearFilters")}</Btn>} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-[20px] border border-border bg-card shadow-card md:block">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-muted-foreground">
                    {[t("ledger.date"), t("ledger.type"), t("ledger.description"), t("transactions.party")].map((heading) => <th key={heading} scope="col" className="px-4 py-3 text-start font-medium">{heading}</th>)}
                    <th scope="col" className="px-4 py-3 text-end font-medium">{t("ledger.amount")}</th>
                  </tr></thead>
                  <tbody>{visible.map((row) => (
                    <tr key={row.key} role="button" tabIndex={0} aria-label={t("transactions.openRecord", { description: row.description })} onClick={() => setSelected(row)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(row); } }} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-accent/40 focus:bg-accent/40 focus:outline-hidden">
                      <td className="whitespace-nowrap px-4 py-3">{formatDate(row.date, lang)}</td>
                      <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5">{typePill(row)}{statusPill(row)}</div></td>
                      <td className="max-w-64 truncate px-4 py-3">{row.description}</td>
                      <td className="max-w-44 truncate px-4 py-3">{row.partyName || "—"}</td>
                      <td className={cn("whitespace-nowrap px-4 py-3 text-end font-semibold", row.incoming ? "text-income" : "text-expense")}><Money value={row.incoming ? row.amount : -row.amount} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>

              <ul className="space-y-3 md:hidden">{visible.map((row) => (
                <li key={row.key}>
                  <button type="button" onClick={() => setSelected(row)} className="w-full rounded-[20px] border border-border bg-card p-4 text-start shadow-card transition-colors hover:bg-accent/30">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                      <div className="min-w-0"><p className="truncate font-semibold">{row.description}</p><p className="mt-0.5 truncate text-sm text-muted-foreground">{[formatDate(row.date, lang), row.partyName].filter(Boolean).join(" · ")}</p></div>
                      <Money value={row.incoming ? row.amount : -row.amount} className={cn("shrink-0 text-end text-lg font-bold", row.incoming ? "text-income" : "text-expense")} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">{typePill(row)}{statusPill(row)}{row.categoryName && <StatusPill tone="grey">{row.categoryName}</StatusPill>}</div>
                  </button>
                </li>
              ))}</ul>
              <Pager page={page} pages={pages} onPage={(p) => setSearch({ page: p > 1 ? p : undefined })} />
            </>
          )}
        </>
      )}

      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side={isMobile ? "bottom" : dir === "rtl" ? "left" : "right"} className="flex max-h-[92dvh] w-full max-w-none flex-col gap-0 rounded-t-[20px] p-0 sm:h-full sm:max-h-none sm:max-w-md sm:rounded-none [&>button]:hidden">
          {selected && <>
            <SheetHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-border px-5 py-4 text-start">
              <div className="min-w-0"><SheetTitle className="truncate text-start text-forest dark:text-foreground">{t("transactions.detailTitle")}</SheetTitle><SheetDescription className="text-start">{t("transactions.detailSub")}</SheetDescription></div>
              <button type="button" onClick={() => setSelected(null)} aria-label={t("common.cancel")} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent"><X className="size-5" /></button>
            </SheetHeader>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              <div className="rounded-[20px] border border-border bg-accent/35 p-4 text-center">
                <div className="flex justify-center">{typePill(selected)}</div>
                <Money value={selected.incoming ? selected.amount : -selected.amount} className={cn("mt-2 block text-3xl font-bold", selected.incoming ? "text-income" : "text-expense")} />
                <p className="mt-1 text-sm text-muted-foreground">{selected.description}</p>
              </div>
              <dl className="divide-y divide-border rounded-[20px] border border-border px-4">
                <Detail label={t("ledger.date")} value={formatDate(selected.date, lang)} />
                <Detail label={t("transactions.party")} value={selected.partyName || t("transactions.notProvided")} />
                {selectedParty?.phone && <Detail label={t("ledger.phone")} value={selectedParty.phone} />}
                {(selected.kind === "income" || selected.kind === "expense") && <Detail label={t("ledger.category")} value={selected.categoryName || t("transactions.notProvided")} />}
                <Detail label={t(selected.kind === "adjustment" ? "cash.reason" : selected.kind === "customerPayment" || selected.kind === "supplierPayment" ? "ledger.note" : "ledger.description")} value={selected.description} />
                {selected.status && <Detail label={t("ledger.status")} value={statusPill(selected)} />}
                {selected.dueDate && <Detail label={t("ledger.dueDate")} value={formatDate(selected.dueDate, lang)} />}
                <Detail label={t("transactions.createdAt")} value={formatDateTime(selected.createdAt, lang)} />
                <Detail label={t("transactions.recordId")} value={<bdi dir="ltr" className="break-all font-mono text-xs">{selected.raw.id}</bdi>} />
              </dl>
              {selected.receipt && <Btn onClick={() => void openReceipt(selected.receipt!)} className="w-full">{t("expense.receipt")}</Btn>}
              <section>
                <h3 className="font-semibold">{t("transactions.history")}</h3>
                <div className="mt-3">
                  {history.isLoading ? <div className="space-y-2" aria-busy="true"><div className="h-12 animate-pulse rounded-xl bg-muted" /><div className="h-12 animate-pulse rounded-xl bg-muted" /></div> : history.isError ? (
                    <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{t("transactions.historyError")}</p><Btn onClick={() => void history.refetch()}>{t("common.tryAgain")}</Btn></div>
                  ) : history.data?.length ? <ol className="space-y-2">{history.data.map((log) => (
                    <li key={log.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5 text-sm">
                      <span className="font-medium">{t(`transactions.audit.${log.action}`)}</span><time className="shrink-0 text-xs text-muted-foreground">{formatDateTime(log.created_at, lang)}</time>
                    </li>
                  ))}</ol> : <p className="text-sm text-muted-foreground">{t("transactions.noHistory")}</p>}
                </div>
              </section>
            </div>
            <div className={cn("grid gap-2 border-t border-border px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]", (selected.kind === "income" || selected.kind === "expense") && "grid-cols-2")}>
              {(selected.kind === "income" || selected.kind === "expense") && <Btn onClick={() => openEdit(selected)}><Pencil className="size-4" />{t("ledger.edit")}</Btn>}
              <Btn variant="danger" onClick={() => setDeleting(true)}><Trash2 className="size-4" />{t("ledger.delete")}</Btn>
            </div>
          </>}
        </SheetContent>
      </Sheet>

      <EntryForm kind={editKind} open={!!editing} onClose={() => setEditing(null)} editing={editing} />

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent className="rounded-[20px] sm:rounded-[20px]">
          <AlertDialogHeader><AlertDialogTitle>{t("ledger.deleteTitle")}</AlertDialogTitle><AlertDialogDescription>{t("ledger.deleteText")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (selected) void actions.softDelete(selected.table, selected.raw.id); setDeleting(false); setSelected(null); }}>{t("ledger.delete")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function amountBound(value: string | undefined): number | null {
  return value ? parseAmount(value, 0) : null;
}

function formatDateTime(value: string, lang: "en" | "ur") {
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return <div className="grid grid-cols-[minmax(7rem,0.7fr)_minmax(0,1.3fr)] gap-3 py-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 text-end font-medium">{value}</dd></div>;
}
