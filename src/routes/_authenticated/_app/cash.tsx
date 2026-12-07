import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, Wallet } from "lucide-react";
import { AdjustCashDialog } from "@/components/ledger/PartyForms";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, Pager, StatusPill } from "@/components/ledger/ui";
import { useCurrentBusiness } from "@/lib/current-business";
import { useCash, useLedger } from "@/lib/ledger-data";
import { cashMovements, todayISO } from "@/lib/ledger";
import { formatDate, periodRange } from "@/lib/dates";
import { usePrefs } from "@/lib/prefs";
import { validateListSearch, type ListSearch } from "@/lib/quick-add";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/cash")({
  validateSearch: validateListSearch,
  head: () => ({ meta: [
    { title: "Cash — ApnaHisab" },
    { name: "description", content: "View cash in hand, cash movements and adjustments in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Cash — ApnaHisab" },
    { property: "og:description", content: "View cash in hand, cash movements and adjustments in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: CashPage,
});

const PAGE_SIZE = 20;
const PERIODS = ["today", "week", "month", "year", "all"] as const;
const TYPES = ["in", "out", "adjustment"] as const;

function CashPage() {
  const { t, lang } = usePrefs();
  const { business } = useCurrentBusiness();
  const ledger = useLedger();
  const cash = useCash();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [adjusting, setAdjusting] = useState(false);
  const setSearch = (patch: ListSearch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });

  const period = PERIODS.find((p) => p === search.filter) ?? "all";
  const type = TYPES.find((x) => x === search.status);
  const moves = useMemo(() => cashMovements(Number(business.opening_cash), "", ledger.data), [business.opening_cash, ledger.data]);
  const names = useMemo(() => new Map([...ledger.customers, ...ledger.suppliers].map((p) => [p.id, p.name])), [ledger.customers, ledger.suppliers]);

  const rows = useMemo(() => {
    const range = period === "all" ? null : periodRange(period, todayISO());
    return moves
      .filter((m) => {
        // The opening cash has no date of its own, so it shows only in the full, unfiltered list.
        if (m.source === "opening") return !range && !type;
        if (range && (m.date < range.from || m.date > range.to)) return false;
        return !type || (type === "adjustment" ? m.source === "adjustment" : type === "in" ? m.amount > 0 : m.amount < 0);
      })
      .reverse();
  }, [moves, period, type]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(search.page ?? 1, 1), pages);
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="animate-fade-up space-y-4">
      <section className="relative overflow-hidden rounded-[20px] bg-forest p-6 text-white shadow-soft sm:p-8">
        <div aria-hidden className="blob -end-16 -top-20 size-56 bg-mint opacity-25" />
        <div className="relative grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm text-white/75"><Wallet className="size-4 text-gold" />{t("cash.inHand")}</p>
            <p className="mt-2 truncate text-4xl font-bold sm:text-5xl">{ledger.isLoading ? "…" : <Money value={cash} />}</p>
            <p className="mt-2 text-sm text-white/70">{t("cash.sub")}</p>
          </div>
          <Btn onClick={() => setAdjusting(true)} disabled={ledger.isLoading || ledger.isError} className="h-12"><SlidersHorizontal className="size-4" />{t("cash.adjust")}</Btn>
        </div>
      </section>

      {ledger.isLoading ? <ListSkeleton /> : ledger.isError ? <LoadError onRetry={ledger.refetch} /> : moves.length <= 1 ? (
        <EmptyState icon={Wallet} title={t("cash.emptyTitle")} text={t("cash.emptyText")} />
      ) : (
        <>
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              {PERIODS.map((p) => <Chip key={p} active={period === p} onClick={() => setSearch({ filter: p === "all" ? undefined : p, page: undefined })}>{t(`ledger.period.${p}`)}</Chip>)}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group">
              <Chip active={!type} onClick={() => setSearch({ status: undefined, page: undefined })}>{t("ledger.all")}</Chip>
              {TYPES.map((x) => <Chip key={x} active={type === x} onClick={() => setSearch({ status: x, page: undefined })}>{t(x === "adjustment" ? "cash.adjustments" : `cash.${x}`)}</Chip>)}
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon={Search} title={t("ledger.noMatch")} text={t("ledger.noMatchSub")} action={<Btn onClick={() => setSearch({ filter: undefined, status: undefined, page: undefined })}>{t("ledger.clearFilters")}</Btn>} />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card shadow-card">
              {visible.map((m) => {
                const label = t(`cash.types.${m.source}`);
                const party = m.partyId ? names.get(m.partyId) : undefined;
                return (
                  <li key={`${m.source}-${m.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3.5 sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.description || party || label}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                        <StatusPill tone={m.source === "adjustment" ? "blue" : m.source === "opening" ? "grey" : m.amount >= 0 ? "green" : "red"}>{label}</StatusPill>
                        {m.date && <span>{formatDate(m.date, lang)}</span>}
                        {m.description && party && <span className="truncate">{party}</span>}
                      </div>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className={cn("font-bold", m.amount >= 0 ? "text-income" : "text-expense")}><Money value={m.amount} /></p>
                      <p className="mt-1 text-xs text-muted-foreground">{t("ledger.runningBalance")}: <Money value={m.balance} /></p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <Pager page={page} pages={pages} onPage={(p) => setSearch({ page: p > 1 ? p : undefined })} />
        </>
      )}

      <AdjustCashDialog open={adjusting} onClose={() => setAdjusting(false)} />
    </div>
  );
}
