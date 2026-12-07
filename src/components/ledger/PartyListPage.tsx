import { useMemo, useState } from "react";
import { Plus, Search, Truck, Users } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { formatPKR } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { usePartySummaries } from "@/lib/ledger-data";
import type { BadgeKind } from "@/lib/ledger";
import type { PartySearch } from "@/lib/party-search";
import { cn } from "@/lib/utils";
import { BadgeChip } from "./BadgeChip";
import { PartyForm, type PartyKind } from "./PartyForms";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, Pager, SummaryStrip, Toolbar } from "./ui";

const PAGE_SIZE = 20;
const FILTERS = ["balance", "clear", "overdue"] as const;
const BADGES: readonly BadgeKind[] = ["does_not_pay", "late", "on_time", "new"];
const SORTS = ["balance", "name", "recent"] as const;
const cents = (n: number) => Math.round(n * 100);
const initial = (name: string) => (Array.from(name.trim())[0] ?? "?").toUpperCase();

/** The Customers and Suppliers list: same layout, different people. */
export function PartyListPage({ kind, search, onSearch, onOpen }: { kind: PartyKind; search: PartySearch; onSearch: (patch: PartySearch) => void; onOpen: (id: string) => void }) {
  const { t, lang } = usePrefs();
  const { summaries, isLoading, isError, refetch } = usePartySummaries(kind);
  const customer = kind === "customer";
  const [formOpen, setFormOpen] = useState(false);
  const status = search.status;
  const badgeFilter = customer ? BADGES.find((b) => b === status) : undefined;
  const sort = SORTS.find((s) => s === search.sort) ?? "balance";

  const rows = useMemo(() => {
    const q = (search.q ?? "").trim().toLowerCase();
    const list = summaries.filter((s) => {
      if (status === "balance" && s.balance <= 0) return false;
      if (status === "clear" && s.balance > 0) return false;
      if (status === "overdue" && s.overdue <= 0) return false;
      if (badgeFilter && s.badge.kind !== badgeFilter) return false;
      return !q || `${s.party.name} ${s.party.phone ?? ""}`.toLowerCase().includes(q);
    });
    return list.sort((a, b) => {
      if (sort === "name") return a.party.name.localeCompare(b.party.name);
      if (sort === "recent") return (b.lastActivity ?? "").localeCompare(a.lastActivity ?? "") || a.party.name.localeCompare(b.party.name);
      return b.balance - a.balance || a.party.name.localeCompare(b.party.name);
    });
  }, [summaries, search.q, status, badgeFilter, sort]);

  const totalOpen = summaries.reduce((s, x) => s + (x.balance > 0 ? cents(x.balance) : 0), 0) / 100;
  const withBalance = summaries.filter((x) => x.balance > 0).length;
  const overdueTotal = summaries.reduce((s, x) => s + cents(x.overdue), 0) / 100;

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(search.page ?? 1, 1), pages);
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filter = (patch: PartySearch) => onSearch({ ...patch, page: undefined });
  const addBtn = <Btn variant="primary" onClick={() => setFormOpen(true)}><Plus className="size-4" />{t(customer ? "customers.add" : "suppliers.add")}</Btn>;

  return (
    <div className="animate-fade-up space-y-4">
      <Toolbar hint={t(customer ? "parties.customerSub" : "parties.supplierSub")}>{addBtn}</Toolbar>

      {isLoading ? <ListSkeleton /> : isError ? <LoadError onRetry={refetch} /> : summaries.length === 0 ? (
        <EmptyState icon={customer ? Users : Truck} title={t(customer ? "parties.customerEmptyTitle" : "parties.supplierEmptyTitle")} text={t(customer ? "parties.customerEmptyText" : "parties.supplierEmptyText")} action={addBtn} />
      ) : (
        <>
          <SummaryStrip items={[
            { label: t(customer ? "parties.totalCustomer" : "parties.totalSupplier"), value: <Money value={totalOpen} />, tone: customer ? "text-income" : "text-expense" },
            { label: t(customer ? "parties.withBalanceCustomer" : "parties.withBalanceSupplier"), value: withBalance },
            { label: t("parties.overdueTotal"), value: <Money value={overdueTotal} />, ...(overdueTotal > 0 ? { tone: "text-expense" } : {}) },
          ]} />

          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              <Chip active={!status} onClick={() => filter({ status: undefined })}>{t("ledger.all")}</Chip>
              {FILTERS.map((f) => <Chip key={f} active={status === f} onClick={() => filter({ status: f })}>{t(`parties.filters.${f}`)}</Chip>)}
              {customer && BADGES.map((b) => <Chip key={b} active={status === b} onClick={() => filter({ status: b })}>{t(`badges.${b}`)}</Chip>)}
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute start-3.5 top-3.5 size-4 text-muted-foreground" />
                <input type="search" aria-label={t("ledger.search")} placeholder={t("parties.searchPh")} value={search.q ?? ""} maxLength={80} onChange={(e) => filter({ q: e.target.value || undefined })} className="h-11 w-full rounded-xl border border-input bg-card pe-3 ps-10 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25" />
              </div>
              <select aria-label={t("parties.sortLabel")} value={sort} onChange={(e) => filter({ sort: e.target.value === "balance" ? undefined : e.target.value })} className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25">
                {SORTS.map((s) => <option key={s} value={s}>{t(`parties.sort.${s}`)}</option>)}
              </select>
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={Search} title={t("ledger.noMatch")} text={t("ledger.noMatchSub")} action={<Btn onClick={() => onSearch({ q: undefined, status: undefined, sort: undefined, page: undefined })}>{t("ledger.clearFilters")}</Btn>} />
          ) : (
            <>
              <ul className="space-y-3">
                {visible.map((s) => {
                  const owes = s.balance > 0;
                  const tone = !owes ? "text-muted-foreground" : s.overdue > 0 ? "text-expense" : "text-foreground";
                  return (
                    <li key={s.party.id} className="relative rounded-[20px] border border-border bg-card p-4 shadow-card transition-colors hover:bg-accent/40">
                      <button type="button" aria-label={s.party.name} onClick={() => onOpen(s.party.id)} className="absolute inset-0 rounded-[20px] focus-visible:ring-3 focus-visible:ring-ring/40" />
                      <div className="pointer-events-none relative flex items-center gap-3">
                        <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-semibold text-gold">{initial(s.party.name)}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate font-semibold">{s.party.name}</p>
                            {customer && <BadgeChip badge={s.badge} className="pointer-events-auto" />}
                          </div>
                          <p className="mt-0.5 truncate text-sm text-muted-foreground">
                            {s.party.phone && <><bdi>{s.party.phone}</bdi>{" · "}</>}
                            {s.lastActivity ? t("parties.lastActivity", { date: formatDate(s.lastActivity, lang) }) : t("parties.noActivity")}
                          </p>
                        </div>
                        <div className="shrink-0 text-end">
                          <p className={cn("text-lg font-bold", tone)}><Money value={s.balance} /></p>
                          {s.overdue > 0 && <p className="text-xs text-expense">{t("parties.overdueOf", { amount: formatPKR(s.overdue) })}</p>}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Pager page={page} pages={pages} onPage={(p) => onSearch({ page: p > 1 ? p : undefined })} />
            </>
          )}
        </>
      )}

      <PartyForm kind={kind} open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}
