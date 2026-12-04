import { useCallback, useMemo, useState } from "react";
import { Download, Paperclip, Pencil, Plus, Search, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { usePrefs } from "@/lib/prefs";
import { useLedger, useLedgerActions } from "@/lib/ledger-data";
import { todayISO, type Expense, type Income } from "@/lib/ledger";
import { formatDate, periodRange } from "@/lib/dates";
import { downloadCSV } from "@/lib/csv";
import { useQuickAdd, type ListSearch } from "@/lib/quick-add";
import { cn } from "@/lib/utils";
import { EntryForm, type EntryKind } from "./EntryForm";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, Pager, StatusPill, SummaryStrip, Toolbar } from "./ui";

const PAGE_SIZE = 20;
export const PERIODS = ["today", "week", "month", "year", "all"] as const;
type Row = { raw: Income | Expense; party: string; category: string; credit: boolean; receipt: string | null };
const total = (rows: Row[]) => rows.reduce((s, r) => s + Math.round(r.raw.amount * 100), 0) / 100;

/** The Income and Expenses list screens: same layout, different records. */
export function EntryListPage({ kind, search, onSearch }: { kind: EntryKind; search: ListSearch; onSearch: (patch: ListSearch) => void }) {
  const { t, lang } = usePrefs();
  const ledger = useLedger();
  const actions = useLedgerActions();
  const income = kind === "income";
  const statuses = income ? (["received", "pending"] as const) : (["paid", "unpaid"] as const);
  const tone = income ? "text-income" : "text-expense";
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Income | Expense | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const openAdd = useCallback(() => { setEditing(null); setFormOpen(true); }, []);
  useQuickAdd(kind, openAdd);

  const period = PERIODS.find((p) => p === search.filter) ?? "all";
  const list: (Income | Expense)[] = income ? ledger.data.incomes : ledger.data.expenses;
  const parties = income ? ledger.customers : ledger.suppliers;
  const cats = ledger.categories.filter((c) => c.kind === kind);

  const rows = useMemo(() => {
    const partyName = new Map(parties.map((p) => [p.id, p.name]));
    const catName = new Map(ledger.categories.map((c) => [c.id, c.name]));
    const range = period === "all" ? null : periodRange(period, todayISO());
    const q = (search.q ?? "").trim().toLowerCase();
    return list
      .map((raw): Row => {
        const pid = "customer_id" in raw ? raw.customer_id : raw.supplier_id;
        return { raw, party: (pid && partyName.get(pid)) || "", category: (raw.category_id && catName.get(raw.category_id)) || "", credit: raw.status === "pending" || raw.status === "unpaid", receipt: "receipt_url" in raw ? raw.receipt_url : null };
      })
      .filter((r) =>
        (!range || (r.raw.entry_date >= range.from && r.raw.entry_date <= range.to)) &&
        (!search.cat || r.raw.category_id === search.cat) &&
        (!search.status || r.raw.status === search.status) &&
        (!q || `${r.raw.description ?? ""} ${r.party}`.toLowerCase().includes(q)))
      .sort((a, b) => b.raw.entry_date.localeCompare(a.raw.entry_date) || b.raw.created_at.localeCompare(a.raw.created_at));
  }, [list, parties, ledger.categories, period, search.q, search.cat, search.status]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(search.page ?? 1, 1), pages);
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const statusLabel = (r: Row) => t(`${kind}.${r.raw.status}`);
  const filter = (patch: ListSearch) => onSearch({ ...patch, page: undefined });

  const exportCsv = () =>
    downloadCSV(`${kind}-${todayISO()}.csv`, [
      [t("ledger.date"), t("ledger.description"), t("ledger.category"), t(income ? "ledger.customer" : "ledger.supplier"), t("ledger.status"), t("ledger.amount")],
      ...rows.map((r) => [r.raw.entry_date, r.raw.description, r.category, r.party, statusLabel(r), r.raw.amount]),
    ]);

  const openReceipt = async (path: string) => {
    // Open the tab during the tap so the browser does not block it, then point it at the short-lived link.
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

  const rowActions = (r: Row) => (
    <div className="flex shrink-0 items-center gap-1">
      {r.receipt && (
        <Btn variant="ghost" onClick={() => void openReceipt(r.receipt!)} className="h-10 px-2.5 text-xs"><Paperclip className="size-4" />{t("expense.receipt")}</Btn>
      )}
      <Btn variant="ghost" aria-label={t("ledger.edit")} title={t("ledger.edit")} onClick={() => { setEditing(r.raw); setFormOpen(true); }} className="size-10 px-0"><Pencil className="size-4" /></Btn>
      <Btn variant="ghost" aria-label={t("ledger.delete")} title={t("ledger.delete")} onClick={() => setDeleting(r)} className="size-10 px-0 hover:text-destructive"><Trash2 className="size-4" /></Btn>
    </div>
  );
  const pill = (r: Row) => <StatusPill tone={r.credit ? "amber" : "green"}>{statusLabel(r)}</StatusPill>;
  const addBtn = <Btn variant="primary" onClick={openAdd}><Plus className="size-4" />{t(`${kind}.add`)}</Btn>;

  return (
    <div className="animate-fade-up space-y-4">
      <Toolbar hint={t(`${kind}.sub`)}>
        <Btn onClick={exportCsv} disabled={rows.length === 0}><Download className="size-4" />{t("ledger.exportCsv")}</Btn>
        {addBtn}
      </Toolbar>

      {ledger.isLoading ? <ListSkeleton /> : ledger.isError ? <LoadError onRetry={ledger.refetch} /> : list.length === 0 ? (
        <EmptyState icon={income ? TrendingUp : TrendingDown} title={t(`${kind}.emptyTitle`)} text={t(`${kind}.emptyText`)} action={addBtn} />
      ) : (
        <>
          <SummaryStrip items={[
            { label: t("ledger.total"), value: <Money value={total(rows)} />, tone },
            { label: t(`${kind}.${statuses[0]}`), value: <Money value={total(rows.filter((r) => !r.credit))} /> },
            { label: t(income ? "income.pendingUdhar" : "expense.unpaid"), value: <Money value={total(rows.filter((r) => r.credit))} /> },
          ]} />

          <div className="space-y-3 print:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              {PERIODS.map((p) => <Chip key={p} active={period === p} onClick={() => filter({ filter: p === "all" ? undefined : p })}>{t(`ledger.period.${p}`)}</Chip>)}
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute start-3.5 top-3.5 size-4 text-muted-foreground" />
                <input type="search" aria-label={t("ledger.search")} placeholder={t(`${kind}.searchPh`)} value={search.q ?? ""} maxLength={80} onChange={(e) => filter({ q: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card pe-3 ps-10 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25" />
              </div>
              <select aria-label={t("ledger.category")} value={search.cat ?? ""} onChange={(e) => filter({ cat: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25">
                <option value="">{t("ledger.allCategories")}</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              <Chip active={!search.status} onClick={() => filter({ status: undefined })}>{t("ledger.all")}</Chip>
              {statuses.map((s) => <Chip key={s} active={search.status === s} onClick={() => filter({ status: s })}>{t(`${kind}.${s}`)}</Chip>)}
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={Search} title={t("ledger.noMatch")} text={t("ledger.noMatchSub")} action={<Btn onClick={() => onSearch({ q: undefined, cat: undefined, status: undefined, filter: undefined, page: undefined })}>{t("ledger.clearFilters")}</Btn>} />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-[20px] border border-border bg-card shadow-card md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      {[t("ledger.date"), t("ledger.description"), t("ledger.category"), t(income ? "ledger.customer" : "ledger.supplier"), t("ledger.status")].map((h) => <th key={h} scope="col" className="px-4 py-3 text-start font-medium">{h}</th>)}
                      <th scope="col" className="px-4 py-3 text-end font-medium">{t("ledger.amount")}</th>
                      <th scope="col" className="px-4 py-3"><span className="sr-only">{t("ledger.actions")}</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.raw.id} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                        <td className="whitespace-nowrap px-4 py-3">{formatDate(r.raw.entry_date, lang)}</td>
                        <td className="max-w-64 truncate px-4 py-3">{r.raw.description || "—"}</td>
                        <td className="px-4 py-3">{r.category ? <StatusPill tone="grey">{r.category}</StatusPill> : "—"}</td>
                        <td className="max-w-40 truncate px-4 py-3">{r.party || "—"}</td>
                        <td className="px-4 py-3">{pill(r)}</td>
                        <td className={cn("whitespace-nowrap px-4 py-3 text-end font-semibold", tone)}><Money value={r.raw.amount} /></td>
                        <td className="px-2 py-1.5"><div className="flex justify-end">{rowActions(r)}</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-3 md:hidden">
                {visible.map((r) => (
                  <li key={r.raw.id} className="rounded-[20px] border border-border bg-card p-4 shadow-card">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{r.raw.description || r.party || r.category || t(`nav.${income ? "income" : "expenses"}`)}</p>
                        <p className="mt-0.5 truncate text-sm text-muted-foreground">{[formatDate(r.raw.entry_date, lang), r.party].filter(Boolean).join(" · ")}</p>
                      </div>
                      <p className={cn("shrink-0 text-end text-lg font-bold", tone)}><Money value={r.raw.amount} /></p>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap gap-1.5">{pill(r)}{r.category && <StatusPill tone="grey">{r.category}</StatusPill>}</div>
                      {rowActions(r)}
                    </div>
                  </li>
                ))}
              </ul>
              <Pager page={page} pages={pages} onPage={(p) => onSearch({ page: p > 1 ? p : undefined })} />
            </>
          )}
        </>
      )}

      <EntryForm kind={kind} open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-[20px] sm:rounded-[20px]">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ledger.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("ledger.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { if (deleting) void actions.softDelete(income ? "income_entries" : "expense_entries", deleting.raw.id); }}>{t("ledger.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
