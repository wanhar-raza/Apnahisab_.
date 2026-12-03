import { useState } from "react";
import { Camera, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field } from "@/components/brand/Field";
import { useT } from "@/lib/prefs";
import { parseAmount, formatPKR } from "@/lib/format";
import { useCash, useLedger, useLedgerActions } from "@/lib/ledger-data";
import { todayISO, type Expense, type Income } from "@/lib/ledger";
import { AmountField, Btn, FormSheet, Notice, Segmented, SelectWithAdd, TextAreaField } from "./ui";

export type EntryKind = "income" | "expense";
type Props = {
  kind: EntryKind;
  open: boolean;
  onClose: () => void;
  editing?: Income | Expense | null;
  /** Opened from a customer or supplier page: that party, on credit (udhar sale / unpaid bill). */
  creditFor?: string | null;
};

const partyOf = (e: Income | Expense) => ("customer_id" in e ? e.customer_id : e.supplier_id);
const isCredit = (e: Income | Expense) => e.status === "pending" || e.status === "unpaid";

export function EntryForm(props: Props) {
  const t = useT();
  const { kind, open, onClose, editing, creditFor } = props;
  const title = creditFor && !editing ? t(kind === "income" ? "customers.addUdhar" : "suppliers.addBill") : t(`${kind}.${editing ? "edit" : "add"}`);
  return (
    <FormSheet open={open} onClose={onClose} title={title}>
      {open && <Body key={editing?.id ?? "new"} {...props} />}
    </FormSheet>
  );
}

function Body({ kind, onClose, editing, creditFor }: Props) {
  const t = useT();
  const { customers, suppliers, categories } = useLedger();
  const cash = useCash();
  const actions = useLedgerActions();
  const income = kind === "income";
  const parties = income ? customers : suppliers;
  const cats = categories.filter((c) => c.kind === kind && (!c.archived || c.id === editing?.category_id));

  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [date, setDate] = useState(editing?.entry_date ?? todayISO());
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [partyId, setPartyId] = useState(editing ? (partyOf(editing) ?? "") : (creditFor ?? ""));
  const [description, setDescription] = useState(editing?.description ?? "");
  const [credit, setCredit] = useState(editing ? isCredit(editing) : !!creditFor);
  const [dueDate, setDueDate] = useState(editing?.due_date ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<"save" | "another" | null>(null);

  const parsed = parseAmount(amount);
  // Cash this expense would leave: when editing a paid expense its old amount is already out of cash.
  const cashAvailable = cash + (editing && !income && editing.status === "paid" ? editing.amount : 0);
  const cashShort = !income && !credit && parsed !== null && parsed > cashAvailable;

  const addCategory = async (name: string) => {
    const { data, error } = await supabase.from("categories").insert({ business_id: actions.businessId, kind, name }).select("id").single();
    if (error) { toast.error(t("common.error")); return null; }
    await actions.refresh();
    return data.id;
  };
  const addParty = async (name: string) => {
    const { data, error } = await supabase.from(income ? "customers" : "suppliers").insert({ business_id: actions.businessId, name }).select("id").single();
    if (error) { toast.error(t("common.error")); return null; }
    await actions.refresh();
    return data.id;
  };

  const save = async (another: boolean) => {
    const errs: Record<string, string> = {};
    if (parsed === null) errs["amount"] = t("ledger.amountInvalid");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs["date"] = t("common.required");
    if (credit && !partyId) errs["party"] = t(income ? "income.customerRequired" : "expense.supplierRequired");
    if (credit && dueDate && dueDate < date) errs["due"] = t("ledger.dueBeforeDate");
    if (file && file.size > 5 * 1024 * 1024) errs["file"] = t("expense.receiptTooBig");
    setErrors(errs);
    if (parsed === null || Object.keys(errs).length) return;
    setSaving(another ? "another" : "save");

    let receipt: string | null = editing && "receipt_url" in editing ? editing.receipt_url : null;
    if (file) {
      const { data: u } = await supabase.auth.getUser();
      const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
      const path = `${u.user?.id}/${actions.businessId}/receipts/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("business-files").upload(path, file, { contentType: file.type });
      if (error) { setSaving(null); toast.error(t("expense.receiptFailed")); return; }
      receipt = path;
    }

    const common = { amount: parsed, entry_date: date, category_id: categoryId || null, description: description.trim().slice(0, 500) || null, due_date: credit ? dueDate || null : null };
    const ok = await actions.run(() => {
      if (income) {
        const row = { ...common, customer_id: partyId || null, status: credit ? "pending" : "received" };
        return editing ? supabase.from("income_entries").update(row).eq("id", editing.id).eq("business_id", actions.businessId) : supabase.from("income_entries").insert({ ...row, business_id: actions.businessId });
      }
      const row = { ...common, supplier_id: partyId || null, status: credit ? "unpaid" : "paid", receipt_url: receipt };
      return editing ? supabase.from("expense_entries").update(row).eq("id", editing.id).eq("business_id", actions.businessId) : supabase.from("expense_entries").insert({ ...row, business_id: actions.businessId });
    }, t(editing ? "ledger.updated" : `${kind}.saved`, { amount: formatPKR(parsed) }));
    setSaving(null);
    if (!ok) return;
    if (another) {
      setAmount("");
      setDescription("");
      setFile(null);
      setErrors({});
    } else onClose();
  };

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(false); }}>
      <AmountField label={t("ledger.amount")} value={amount} onChange={setAmount} error={errors["amount"]} autoFocus={!editing} />
      <Field label={t("ledger.date")} type="date" value={date} max="2100-12-31" onChange={(e) => setDate(e.target.value)} error={errors["date"]} />
      <SelectWithAdd label={t("ledger.category")} value={categoryId} onChange={setCategoryId} options={cats} placeholder={t("ledger.noCategory")} addLabel={t("ledger.addCategory")} onAdd={addCategory} />
      <SelectWithAdd
        label={`${t(income ? "ledger.customer" : "ledger.supplier")}${credit ? "" : ` (${t("common.optional")})`}`}
        value={partyId} onChange={setPartyId} options={parties} placeholder={t(income ? "ledger.noCustomer" : "ledger.noSupplier")}
        addLabel={t(income ? "customers.add" : "suppliers.add")} onAdd={addParty} error={errors["party"]} disabled={!!creditFor && !editing}
      />
      <TextAreaField label={t("ledger.description")} value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
      <Segmented
        label={t("ledger.paymentStatus")} value={credit ? "credit" : "now"} onChange={(v) => setCredit(v === "credit")} disabled={!!creditFor && !editing}
        options={[{ value: "now", label: t(income ? "income.receivedNow" : "expense.paidNow") }, { value: "credit", label: t(income ? "income.pendingUdhar" : "expense.unpaid") }]}
      />
      {credit ? (
        <>
          <Field label={`${t("ledger.dueDate")} (${t("common.optional")})`} type="date" value={dueDate} min={date} onChange={(e) => setDueDate(e.target.value)} error={errors["due"]} hint={t("ledger.dueHint")} />
          <Notice tone="info">{t(income ? "income.udharNote" : "expense.unpaidNote")}</Notice>
        </>
      ) : (
        <Notice tone="info">{t(income ? "income.cashNote" : "expense.cashNote")}</Notice>
      )}
      {cashShort && <Notice>{t("expense.cashShort", { cash: formatPKR(cashAvailable) })}</Notice>}
      {!income && (
        <div className="space-y-1.5">
          <span className="text-sm font-medium">{t("expense.receipt")} ({t("common.optional")})</span>
          <label className="flex h-14 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-card px-4 text-sm font-medium hover:bg-accent">
            {file ? <Paperclip className="size-5 text-forest dark:text-mint" /> : <Camera className="size-5 text-muted-foreground" />}
            <span className="min-w-0 truncate">{file?.name ?? (editing && "receipt_url" in editing && editing.receipt_url ? t("expense.receiptReplace") : t("expense.receiptAdd"))}</span>
            <input type="file" accept="image/*,application/pdf" capture="environment" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          {errors["file"] && <p className="text-sm text-destructive">{errors["file"]}</p>}
        </div>
      )}
      <div className="grid gap-2 pt-2">
        <Btn type="submit" variant="primary" loading={saving === "save"} disabled={saving !== null} className="h-12 text-base">{t("common.save")}</Btn>
        {!editing && <Btn loading={saving === "another"} disabled={saving !== null} onClick={() => void save(true)} className="h-12">{t("ledger.saveAnother")}</Btn>}
        <Btn variant="ghost" onClick={onClose} className="h-12">{t("common.cancel")}</Btn>
      </div>
    </form>
  );
}
