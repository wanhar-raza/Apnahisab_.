import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Field } from "@/components/brand/Field";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/prefs";
import { formatPKR, parseAmount } from "@/lib/format";
import { useCash, useLedgerActions } from "@/lib/ledger-data";
import { todayISO, type Party } from "@/lib/ledger";
import { AmountField, Btn, FormSheet, Money, Notice, Segmented, TextAreaField } from "./ui";

export type PartyKind = "customer" | "supplier";
const ns = (kind: PartyKind) => (kind === "customer" ? "customers" : "suppliers");

export function PartyForm({ kind, open, onClose, editing }: { kind: PartyKind; open: boolean; onClose: () => void; editing?: Party | null }) {
  const t = useT();
  return (
    <FormSheet open={open} onClose={onClose} title={t(`${ns(kind)}.${editing ? "edit" : "add"}`)}>
      {open && <PartyBody key={editing?.id ?? "new"} kind={kind} onClose={onClose} editing={editing ?? null} />}
    </FormSheet>
  );
}

function PartyBody({ kind, onClose, editing }: { kind: PartyKind; onClose: () => void; editing: Party | null }) {
  const t = useT();
  const actions = useLedgerActions();
  const [name, setName] = useState(editing?.name ?? "");
  const [phone, setPhone] = useState(editing?.phone ?? "");
  const [address, setAddress] = useState(editing?.address ?? "");
  const [opening, setOpening] = useState(editing ? String(editing.opening_balance) : "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const errs: Record<string, string> = {};
    const open = opening.trim() === "" ? 0 : parseAmount(opening, 0);
    if (!name.trim()) errs["name"] = t("common.required");
    if (open === null) errs["opening"] = t("ledger.amountInvalid");
    if (phone && !/^[+\d][\d\s-]{5,19}$/.test(phone.trim())) errs["phone"] = t("ledger.phoneInvalid");
    setErrors(errs);
    if (open === null || Object.keys(errs).length) return;
    setSaving(true);
    const row = { name: name.trim().slice(0, 120), phone: phone.trim() || null, address: address.trim().slice(0, 300) || null, notes: notes.trim().slice(0, 1000) || null, opening_balance: open };
    const table = kind === "customer" ? "customers" : "suppliers";
    const ok = await actions.run(
      () => (editing ? supabase.from(table).update(row).eq("id", editing.id).eq("business_id", actions.businessId) : supabase.from(table).insert({ ...row, business_id: actions.businessId })),
      t(editing ? "ledger.updated" : `${ns(kind)}.saved`, { name: row.name }),
    );
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Field label={t("ledger.name")} value={name} maxLength={120} autoFocus={!editing} onChange={(e) => setName(e.target.value)} error={errors["name"]} />
      <Field label={`${t("ledger.phone")} (${t("common.optional")})`} type="tel" inputMode="tel" dir="ltr" placeholder="03001234567" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} error={errors["phone"]} />
      <Field label={`${t("ledger.address")} (${t("common.optional")})`} value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
      <AmountField label={t(`${ns(kind)}.opening`)} value={opening} onChange={setOpening} error={errors["opening"]} hint={t(`${ns(kind)}.openingHint`)} />
      <TextAreaField label={`${t("ledger.notes")} (${t("common.optional")})`} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      <div className="grid gap-2 pt-2">
        <Btn type="submit" variant="primary" loading={saving} className="h-12 text-base">{t("common.save")}</Btn>
        <Btn variant="ghost" onClick={onClose} className="h-12">{t("common.cancel")}</Btn>
      </div>
    </form>
  );
}

/** Receive a customer's payment (cash up, udhar down) or pay a supplier (cash down, payable down). Never income or expense again. */
export function PaymentForm({ kind, party, balance, open, onClose }: { kind: PartyKind; party: Party; balance: number; open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <FormSheet open={open} onClose={onClose} title={t(`${ns(kind)}.payTitle`)} description={party.name}>
      {open && <PaymentBody kind={kind} party={party} balance={balance} onClose={onClose} />}
    </FormSheet>
  );
}

function PaymentBody({ kind, party, balance, onClose }: { kind: PartyKind; party: Party; balance: number; onClose: () => void }) {
  const t = useT();
  const actions = useLedgerActions();
  const cash = useCash();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const parsed = parseAmount(amount);
  const customer = kind === "customer";

  const save = async () => {
    if (parsed === null) { setError(t("ledger.amountInvalid")); return; }
    setError(undefined);
    setSaving(true);
    const base = { business_id: actions.businessId, amount: parsed, payment_date: date || todayISO(), note: note.trim().slice(0, 500) || null };
    const ok = await actions.run(
      () => (customer ? supabase.from("customer_payments").insert({ ...base, customer_id: party.id }) : supabase.from("supplier_payments").insert({ ...base, supplier_id: party.id })),
      t(`${ns(kind)}.paySaved`, { amount: formatPKR(parsed), name: party.name }),
    );
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-accent/50 p-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{t(`${ns(kind)}.balance`)}</p>
          <p className={customer ? "text-2xl font-bold text-income" : "text-2xl font-bold text-expense"}><Money value={balance} /></p>
        </div>
        {balance > 0 && <Btn onClick={() => setAmount(String(balance))}>{t("ledger.payFull")}</Btn>}
      </div>
      <AmountField label={t("ledger.amount")} value={amount} onChange={setAmount} error={error} autoFocus />
      <Field label={t("ledger.date")} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <TextAreaField label={`${t("ledger.note")} (${t("common.optional")})`} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      {parsed !== null && parsed > balance && <Notice>{t(`${ns(kind)}.aboveBalance`, { balance: formatPKR(Math.max(balance, 0)) })}</Notice>}
      {!customer && parsed !== null && parsed > cash && <Notice>{t("expense.cashShort", { cash: formatPKR(cash) })}</Notice>}
      <Notice tone="info">{t(`${ns(kind)}.payNote`)}</Notice>
      <div className="grid gap-2 pt-2">
        <Btn type="submit" variant="primary" loading={saving} className="h-12 text-base">{t("common.save")}</Btn>
        <Btn variant="ghost" onClick={onClose} className="h-12">{t("common.cancel")}</Btn>
      </div>
    </form>
  );
}

/** Cash adjustment: changes Cash only and always needs a reason. */
export function AdjustCashDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[20px] sm:rounded-[20px]">
        <DialogHeader className="text-start">
          <DialogTitle>{t("cash.adjust")}</DialogTitle>
          <DialogDescription>{t("cash.adjustSub")}</DialogDescription>
        </DialogHeader>
        {open && <AdjustBody onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function AdjustBody({ onClose }: { onClose: () => void }) {
  const t = useT();
  const actions = useLedgerActions();
  const cash = useCash();
  const [mode, setMode] = useState<"set" | "add" | "remove">("set");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const parsed = parseAmount(amount, mode === "set" ? 0 : 0.01);
  const delta = parsed === null ? null : Math.round((mode === "set" ? parsed - cash : mode === "add" ? parsed : -parsed) * 100) / 100;

  const save = async () => {
    const errs: Record<string, string> = {};
    if (delta === null) errs["amount"] = t("ledger.amountInvalid");
    else if (delta === 0) errs["amount"] = t("cash.noChange");
    if (!reason.trim()) errs["reason"] = t("cash.reasonRequired");
    setErrors(errs);
    if (delta === null || Object.keys(errs).length) return;
    setSaving(true);
    const ok = await actions.run(() => supabase.from("cash_adjustments").insert({ business_id: actions.businessId, amount: delta, adjustment_date: todayISO(), reason: reason.trim().slice(0, 300) }), t("cash.adjusted"));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="text-sm text-muted-foreground">{t("cash.inHand")}: <Money value={cash} className="font-semibold text-foreground" /></p>
      <Segmented label={t("cash.adjustHow")} value={mode} onChange={setMode} options={[{ value: "set", label: t("cash.setBalance") }, { value: "add", label: t("cash.addCash") }, { value: "remove", label: t("cash.removeCash") }]} />
      <AmountField label={t(mode === "set" ? "cash.newBalance" : "ledger.amount")} value={amount} onChange={setAmount} error={errors["amount"]} autoFocus />
      <TextAreaField label={t("cash.reason")} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} error={errors["reason"]} placeholder={t("cash.reasonPh")} />
      {delta !== null && delta !== 0 && <Notice tone="info">{t(delta > 0 ? "cash.willAdd" : "cash.willRemove", { amount: formatPKR(Math.abs(delta)), balance: formatPKR(cash + delta) })}</Notice>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Btn variant="ghost" onClick={onClose} className="h-12 max-sm:order-2">{t("common.cancel")}</Btn>
        <Btn type="submit" variant="primary" loading={saving} className="h-12 text-base">{t("common.save")}</Btn>
      </div>
    </form>
  );
}
