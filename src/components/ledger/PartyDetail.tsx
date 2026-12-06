import { useMemo, useState } from "react";
import { ArrowLeft, MessageCircle, Pencil, Phone, Plus, Send, Trash2, Truck, Users, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { usePrefs } from "@/lib/prefs";
import { formatPKR } from "@/lib/format";
import { formatDate } from "@/lib/dates";
import { useLedgerActions, usePartySummaries } from "@/lib/ledger-data";
import { customerEntries, partyLedger, supplierEntries } from "@/lib/ledger";
import { cn } from "@/lib/utils";
import { BadgeChip } from "./BadgeChip";
import { EntryForm } from "./EntryForm";
import { PartyForm, PaymentForm, type PartyKind } from "./PartyForms";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money } from "./ui";

type Tab = "ledger" | "info";
const initial = (name: string) => (Array.from(name.trim())[0] ?? "?").toUpperCase();
/** Pakistani numbers: 0300 1234567 becomes 923001234567 for a WhatsApp link. */
function waDigits(phone: string | null): string {
  const d = (phone ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) return d.slice(2);
  if (d.startsWith("0")) return `92${d.slice(1)}`;
  return d;
}
const linkBtn = "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40";

/** One customer's or supplier's page: balance, actions and the ledger. */
export function PartyDetail({ kind, id, tab, onTab, onBack }: { kind: PartyKind; id: string; tab: Tab; onTab: (tab: Tab) => void; onBack: () => void }) {
  const { t, lang } = usePrefs();
  const customer = kind === "customer";
  const ns = customer ? "customers" : "suppliers";
  const { data, summaries, isLoading, isError, refetch } = usePartySummaries(kind);
  const actions = useLedgerActions();
  const summary = summaries.find((s) => s.party.id === id);
  const [editOpen, setEditOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Newest first.
  const rows = useMemo(() => {
    if (!summary) return [];
    const entries = customer ? customerEntries(data, id) : supplierEntries(data, id);
    const payments = (customer ? data.customerPayments : data.supplierPayments).filter((p) => p.party_id === id);
    return partyLedger(summary.party, entries, payments).reverse();
  }, [summary, data, customer, id]);

  const back = <Btn variant="ghost" onClick={onBack} className="-ms-2 w-fit"><ArrowLeft className="size-4 rtl:rotate-180" />{t("parties.back")}</Btn>;
  if (isLoading) return <div className="space-y-4">{back}<ListSkeleton rows={4} /></div>;
  if (isError) return <LoadError onRetry={refetch} />;
  if (!summary) return <div className="space-y-4">{back}<EmptyState icon={customer ? Users : Truck} title={t("parties.notFound")} text={t("parties.notFoundText")} /></div>;

  const { party, balance, overdue, badge } = summary;
  const canDelete = rows.length === 0;
  const wa = waDigits(party.phone);
  const statement = [
    `${t("parties.statementTitle")}: ${party.name}`,
    `${t(`${ns}.balance`)}: ${formatPKR(balance)}`,
    ...(rows.length
      ? [t("parties.statementRecent"), ...rows.slice(0, 5).map((r) => `${formatDate(r.date, lang)}  ${r.debit > 0 ? "+" : "-"}${formatPKR(r.debit > 0 ? r.debit : r.credit)}  ${r.kind === "opening" ? t("parties.openingRow") : (r.description ?? "")}`.trim())]
      : []),
  ].join("\n");
  const debitLabel = t(customer ? "parties.debitCustomer" : "parties.debitSupplier");
  const creditLabel = t(customer ? "parties.creditCustomer" : "parties.creditSupplier");

  const remove = async () => {
    const table = customer ? "customers" : "suppliers";
    const ok = await actions.run(
      () => supabase.from(table).update({ deleted_at: new Date().toISOString() }).eq("id", party.id).eq("business_id", actions.businessId),
      t("parties.deleted", { name: party.name }),
    );
    if (ok) onBack();
  };

  const info: { label: string; value: React.ReactNode }[] = [
    { label: t("ledger.phone"), value: party.phone ? <bdi>{party.phone}</bdi> : "—" },
    { label: t("ledger.address"), value: party.address || "—" },
    { label: t("ledger.notes"), value: party.notes || "—" },
    { label: t("parties.openingBalance"), value: <Money value={party.opening_balance} /> },
    { label: t("parties.added"), value: formatDate(party.created_at.slice(0, 10), lang) },
  ];

  return (
    <div className="animate-fade-up space-y-4">
      {back}

      <section className="rounded-[20px] border border-border bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-forest text-xl font-semibold text-gold">{initial(party.name)}</span>
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="truncate text-xl font-bold text-forest dark:text-foreground">{party.name}</h2>
                {customer && <BadgeChip badge={badge} />}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{party.phone ? <bdi>{party.phone}</bdi> : t("parties.noPhone")}</p>
            </div>
          </div>
          <div className="text-end">
            <p className="text-sm text-muted-foreground">{t(`${ns}.balance`)}</p>
            <p className={cn("text-3xl font-bold", balance <= 0 ? "text-muted-foreground" : customer ? "text-income" : "text-expense")}><Money value={balance} /></p>
            {overdue > 0 && <p className="text-sm text-expense">{t("parties.overdueOf", { amount: formatPKR(overdue) })}</p>}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Btn variant="primary" onClick={() => setPayOpen(true)}><Wallet className="size-4" />{t(`${ns}.payTitle`)}</Btn>
          <Btn onClick={() => setEntryOpen(true)}><Plus className="size-4" />{t(customer ? "customers.addUdhar" : "suppliers.addBill")}</Btn>
          {party.phone && <a href={`tel:${party.phone.replace(/[^\d+]/g, "")}`} className={linkBtn}><Phone className="size-4" />{t("parties.call")}</a>}
          {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={linkBtn}><MessageCircle className="size-4" />{t("parties.whatsapp")}</a>}
          <a href={`https://wa.me/${wa}?text=${encodeURIComponent(statement)}`} target="_blank" rel="noopener noreferrer" className={linkBtn}><Send className="size-4 rtl:-scale-x-100" />{t("parties.share")}</a>
          <Btn onClick={() => setEditOpen(true)}><Pencil className="size-4" />{t("ledger.edit")}</Btn>
          {canDelete && <Btn variant="ghost" onClick={() => setDeleteOpen(true)} className="hover:text-destructive"><Trash2 className="size-4" />{t("ledger.delete")}</Btn>}
        </div>
        {!canDelete && <p className="mt-3 text-xs text-muted-foreground">{t("parties.cannotDelete")}</p>}
      </section>

      <div className="flex gap-2" role="group">
        <Chip active={tab === "ledger"} onClick={() => onTab("ledger")}>{t("parties.tabLedger")}</Chip>
        <Chip active={tab === "info"} onClick={() => onTab("info")}>{t("parties.tabInfo")}</Chip>
      </div>

      {tab === "ledger" ? (
        rows.length === 0 ? (
          <EmptyState icon={customer ? Users : Truck} title={t("parties.ledgerEmptyTitle")} text={t(customer ? "parties.ledgerEmptyCustomer" : "parties.ledgerEmptySupplier")} />
        ) : (
          <div className="overflow-x-auto rounded-[20px] border border-border bg-card shadow-card">
            <table className="w-full min-w-[34rem] text-sm">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th scope="col" className="px-4 py-3 text-start font-medium">{t("ledger.date")}</th>
                  <th scope="col" className="px-4 py-3 text-start font-medium">{t("ledger.description")}</th>
                  <th scope="col" className="px-4 py-3 text-end font-medium">{debitLabel}</th>
                  <th scope="col" className="px-4 py-3 text-end font-medium">{creditLabel}</th>
                  <th scope="col" className="px-4 py-3 text-end font-medium">{t("ledger.runningBalance")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                    <td className="whitespace-nowrap px-4 py-3">{formatDate(r.date, lang)}</td>
                    <td className="max-w-56 truncate px-4 py-3">{r.kind === "opening" ? t("parties.openingRow") : r.description || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-end">{r.debit > 0 ? <Money value={r.debit} /> : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-end text-income">{r.credit > 0 ? <Money value={r.credit} /> : "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-end font-semibold"><Money value={r.balance} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <dl className="divide-y divide-border rounded-[20px] border border-border bg-card px-5 shadow-card">
          {info.map((i) => (
            <div key={i.label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-3 text-sm">
              <dt className="text-muted-foreground">{i.label}</dt>
              <dd className="min-w-0 break-words">{i.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <PartyForm kind={kind} open={editOpen} onClose={() => setEditOpen(false)} editing={party} />
      <PaymentForm kind={kind} party={party} balance={balance} open={payOpen} onClose={() => setPayOpen(false)} />
      <EntryForm kind={customer ? "income" : "expense"} open={entryOpen} onClose={() => setEntryOpen(false)} creditFor={party.id} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="rounded-[20px] sm:rounded-[20px]">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("parties.deleteTitle", { name: party.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("parties.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => void remove()}>{t("ledger.delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
