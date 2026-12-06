import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Keyboard, NotebookPen, Pencil, Search } from "lucide-react";
import { BadgeChip } from "@/components/ledger/BadgeChip";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, StatusPill, Toolbar } from "@/components/ledger/ui";
import { NotebookMicButton } from "@/components/notebook/NotebookMicButton";
import { NotebookSheet, type NotebookSession } from "@/components/notebook/NotebookSheet";
import { useCurrentBusiness } from "@/lib/current-business";
import { formatDate } from "@/lib/dates";
import { addDays, todayISO, type BadgeInfo } from "@/lib/ledger";
import { usePartySummaries } from "@/lib/ledger-data";
import { draftFromRow, useNotebookEntries, type NotebookRow } from "@/lib/notebook-data";
import { usePrefs } from "@/lib/prefs";
import { validateListSearch } from "@/lib/quick-add";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/notebook")({
  validateSearch: validateListSearch,
  head: () => ({
    meta: [
      { title: "Notebook — ApnaHisab" },
      { name: "description", content: "Speak or type Roman Urdu notes, review drafts, and save them to your ApnaHisab ledger." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Notebook — ApnaHisab" },
      { property: "og:description", content: "Speak or type Roman Urdu notes, review drafts, and save them to your ApnaHisab ledger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotebookPage,
});

const FILTERS = ["all", "udhar_diya", "paisa_mila", "drafts"] as const;
type Filter = (typeof FILTERS)[number];

function NotebookPage() {
  const { t, lang } = usePrefs();
  const { business } = useCurrentBusiness();
  const notebook = useNotebookEntries();
  const { summaries } = usePartySummaries("customer");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const sessionCounter = useRef(0);
  const [session, setSession] = useState<NotebookSession | null>(null);

  useEffect(() => setSession(null), [business.id]);

  const openTyping = (text = "") => {
    sessionCounter.current += 1;
    setSession({ id: sessionCounter.current, text, drafts: null });
  };
  const openDraft = (row: NotebookRow) => {
    sessionCounter.current += 1;
    setSession({ id: sessionCounter.current, text: "", drafts: [draftFromRow(row)] });
  };
  const filter: Filter = FILTERS.includes(search.filter as Filter) ? search.filter as Filter : "all";
  const setFilter = (next: Filter) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, filter: next === "all" ? undefined : next }), replace: true });
  };

  const customerNames = useMemo(() => new Map(summaries.map((summary) => [summary.party.id, summary.party.name])), [summaries]);
  const badges = useMemo(() => new Map(summaries.map((summary) => [summary.party.id, summary.badge])), [summaries]);
  const rows = useMemo(() => {
    const query = (search.q ?? "").trim().toLocaleLowerCase();
    return notebook.entries.filter((row) => {
      if (filter === "drafts" && row.status !== "draft") return false;
      if ((filter === "udhar_diya" || filter === "paisa_mila") && row.entry_type !== filter) return false;
      const customerName = (row.customer_id && customerNames.get(row.customer_id)) || row.customer_name || "";
      return !query || customerName.toLocaleLowerCase().includes(query);
    });
  }, [notebook.entries, filter, search.q, customerNames]);

  const groups = useMemo(() => {
    const grouped = new Map<string, NotebookRow[]>();
    for (const row of rows) {
      const current = grouped.get(row.entry_date);
      if (current) current.push(row);
      else grouped.set(row.entry_date, [row]);
    }
    return [...grouped.entries()];
  }, [rows]);

  const today = todayISO();
  const yesterday = addDays(today, -1);
  const groupLabel = (date: string) => date === today
    ? t("notebook.today")
    : date === yesterday
      ? t("notebook.yesterday")
      : formatDate(date, lang);
  const timeLabel = (iso: string) => new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-PK", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

  const typeAction = (
    <Btn onClick={() => openTyping()}><Keyboard className="size-4" />{t("notebook.typeEntry")}</Btn>
  );

  return (
    <div className="animate-fade-up space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-forest dark:text-foreground">{t("notebook.title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("notebook.subtitle")}</p>
        </div>
        <NotebookMicButton onTranscript={openTyping} onTypeFallback={() => openTyping()} />
      </div>

      <Toolbar hint={t("notebook.listHint")}>{typeAction}</Toolbar>

      {notebook.isLoading ? (
        <ListSkeleton />
      ) : notebook.isError ? (
        <LoadError onRetry={() => void notebook.refetch()} />
      ) : notebook.entries.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={t("notebook.emptyTitle")}
          text={t("notebook.emptyText")}
          action={typeAction}
        />
      ) : (
        <>
          <div className="space-y-3">
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute start-3.5 top-3.5 size-4 text-muted-foreground" />
              <input
                type="search"
                aria-label={t("ledger.search")}
                placeholder={t("notebook.searchPlaceholder")}
                value={search.q ?? ""}
                maxLength={80}
                onChange={(event) => void navigate({
                  to: ".",
                  search: (previous) => ({ ...previous, q: event.target.value || undefined }),
                  replace: true,
                })}
                className="h-11 w-full rounded-xl border border-input bg-card pe-3 ps-10 text-sm outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t("ledger.status")}>
              {FILTERS.map((item) => (
                <Chip key={item} active={filter === item} onClick={() => setFilter(item)}>
                  {item === "all" ? t("ledger.all") : item === "drafts" ? t("notebook.drafts") : t(`notebook.types.${item}`)}
                </Chip>
              ))}
            </div>
          </div>

          {groups.length === 0 ? (
            <EmptyState
              icon={Search}
              title={t("ledger.noMatch")}
              text={t("ledger.noMatchSub")}
              action={<Btn onClick={() => void navigate({ to: ".", search: {}, replace: true })}>{t("ledger.clearFilters")}</Btn>}
            />
          ) : (
            <div className="space-y-5">
              {groups.map(([date, entries]) => (
                <section key={date} className="space-y-3" aria-labelledby={`notebook-${date}`}>
                  <h3 id={`notebook-${date}`} className="text-sm font-semibold text-muted-foreground">{groupLabel(date)}</h3>
                  <div className="grid gap-3 lg:grid-cols-2">
                    {entries.map((row) => {
                      const name = (row.customer_id && customerNames.get(row.customer_id)) || row.customer_name;
                      const badge = row.customer_id ? badges.get(row.customer_id) : undefined;
                      return (
                        <article key={row.id} className="ruled-paper rounded-[20px] border border-border bg-background p-4 shadow-card">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate font-semibold">{name || t("notebook.noCustomer")}</p>
                                {badge && <BadgeChip badge={badge as BadgeInfo} />}
                              </div>
                              <p className="mt-1 text-xs text-muted-foreground">{timeLabel(row.created_at)}</p>
                            </div>
                            <p className={cn("shrink-0 text-lg font-bold", row.entry_type === "kharcha" ? "text-expense" : "text-income")}>
                              {row.amount === null ? "—" : <Money value={row.amount} />}
                            </p>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {row.entry_type && (
                              <StatusPill tone={row.entry_type === "kharcha" ? "red" : row.entry_type === "udhar_diya" ? "amber" : row.entry_type === "sale" ? "blue" : "green"}>
                                {t(`notebook.types.${row.entry_type}`)}
                              </StatusPill>
                            )}
                            <StatusPill tone={row.status === "saved" ? "green" : "grey"}>
                              {t(`notebook.status.${row.status}`)}
                            </StatusPill>
                          </div>
                          {row.note && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground/90">{row.note}</p>}
                          {row.status === "draft" && (
                            <div className="mt-3 flex justify-end">
                              <Btn variant="ghost" onClick={() => openDraft(row)} className="h-9 px-3">
                                <Pencil className="size-4" />{t("notebook.reviewDraft")}
                              </Btn>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      {session && <NotebookSheet key={session.id} session={session} onClose={() => setSession(null)} />}
    </div>
  );
}
