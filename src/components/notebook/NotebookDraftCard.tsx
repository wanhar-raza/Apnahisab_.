import { useState } from "react";
import { Check, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Field } from "@/components/brand/Field";
import { useLedgerActions } from "@/lib/ledger-data";
import { addDays, type Party } from "@/lib/ledger";
import { formatPKR, parseAmount } from "@/lib/format";
import { matchCustomer, type NotebookDraft, type NotebookField } from "@/lib/notebook";
import { useT } from "@/lib/prefs";
import { AmountField, Btn, SelectField, TextAreaField } from "@/components/ledger/ui";

type LinkedTable = "income_entries" | "expense_entries" | "customer_payments";
type Busy = "save" | "discard" | "customer" | null;

function Uncertain({ show, label }: { show: boolean; label: string }) {
  if (!show) return null;
  return (
    <span className="absolute end-0 top-0 rounded-full bg-warning/20 px-2 py-0.5 text-[11px] font-semibold text-foreground">
      {label}
    </span>
  );
}

export function NotebookDraftCard({
  draft,
  customers,
  onDone,
  refreshNotebook,
}: {
  draft: NotebookDraft;
  customers: Party[];
  onDone: (id: string) => void;
  refreshNotebook: () => Promise<unknown>;
}) {
  const t = useT();
  const actions = useLedgerActions();
  const [value, setValue] = useState(draft);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState<Busy>(null);

  const update = <K extends keyof NotebookDraft>(key: K, next: NotebookDraft[K]) => {
    setValue((current) => ({
      ...current,
      [key]: next,
      ...(key === "customer_name" ? { customer_id: null } : {}),
      uncertain_fields: current.uncertain_fields.filter((field) => field !== key),
    }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const uncertain = (field: NotebookField) => value.uncertain_fields.includes(field);
  const uncertainLabel = t("notebook.uncertain");
  const fuzzyMatch = matchCustomer(value.customer_name, customers);
  const customer = customers.find((item) => item.id === value.customer_id) ?? fuzzyMatch;
  const needsCustomer = value.type === "udhar_diya" || value.type === "paisa_mila";

  const addCustomer = async () => {
    const name = value.customer_name.trim().slice(0, 120);
    if (!name) return;
    setBusy("customer");
    const { data, error } = await supabase
      .from("customers")
      .insert({ business_id: actions.businessId, name })
      .select("id,name")
      .single();
    if (error) {
      toast.error(t("common.error"));
      setBusy(null);
      return;
    }
    setValue((current) => ({ ...current, customer_id: data.id, customer_name: data.name }));
    await actions.refresh();
    toast.success(t("notebook.customerAdded", { name: data.name }));
    setBusy(null);
  };

  const save = async () => {
    const amount = parseAmount(value.amount);
    const nextErrors: Record<string, string> = {};
    if (amount === null) nextErrors["amount"] = t("ledger.amountInvalid");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.date)) nextErrors["date"] = t("common.required");
    if (needsCustomer && !customer) nextErrors["customer_name"] = t("notebook.customerRequired");
    if (value.type === "udhar_diya" && value.due_date && value.due_date < value.date) {
      nextErrors["due_date"] = t("ledger.dueBeforeDate");
    }
    setErrors(nextErrors);
    if (amount === null || Object.keys(nextErrors).length > 0) return;

    setBusy("save");
    const note = value.note.trim().slice(0, 500) || null;
    const customerName = value.customer_name.trim().slice(0, 120) || null;
    const customerId = customer?.id ?? null;
    const dueDate = value.type === "udhar_diya" ? value.due_date || addDays(value.date, 30) : null;
    let linked: { table: LinkedTable; id: string } | null = null;

    if (value.type === "udhar_diya" || value.type === "sale") {
      const pending = value.type === "udhar_diya";
      const { data, error } = await supabase
        .from("income_entries")
        .insert({
          business_id: actions.businessId,
          amount,
          entry_date: value.date,
          customer_id: customerId,
          description: note,
          status: pending ? "pending" : "received",
          due_date: pending ? dueDate : null,
        })
        .select("id")
        .single();
      if (!error) linked = { table: "income_entries", id: data.id };
      else {
        toast.error(t("common.error"));
        setBusy(null);
        return;
      }
    } else if (value.type === "paisa_mila") {
      const { data, error } = await supabase
        .from("customer_payments")
        .insert({
          business_id: actions.businessId,
          customer_id: customerId!,
          amount,
          payment_date: value.date,
          note,
        })
        .select("id")
        .single();
      if (!error) linked = { table: "customer_payments", id: data.id };
      else {
        toast.error(t("common.error"));
        setBusy(null);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("expense_entries")
        .insert({
          business_id: actions.businessId,
          amount,
          entry_date: value.date,
          supplier_id: null,
          description: note,
          status: "paid",
          due_date: null,
        })
        .select("id")
        .single();
      if (!error) linked = { table: "expense_entries", id: data.id };
      else {
        toast.error(t("common.error"));
        setBusy(null);
        return;
      }
    }

    if (!linked) {
      setBusy(null);
      return;
    }
    const { error: notebookError } = await supabase
      .from("notebook_entries")
      .update({
        customer_name: customerName,
        customer_id: customerId,
        amount,
        entry_type: value.type,
        entry_date: value.date,
        due_date: dueDate,
        note,
        status: "saved",
        linked_table: linked.table,
        linked_record_id: linked.id,
      })
      .eq("id", value.id)
      .eq("business_id", actions.businessId);

    if (notebookError) {
      // Do not leave an unlinked ledger row that a retry would duplicate.
      await supabase
        .from(linked.table as "income_entries")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", linked.id)
        .eq("business_id", actions.businessId);
      await actions.refresh();
      toast.error(t("common.error"));
      setBusy(null);
      return;
    }

    await Promise.all([actions.refresh(), refreshNotebook()]);
    toast.success(t("notebook.saved", { amount: formatPKR(amount) }));
    setBusy(null);
    onDone(value.id);
  };

  const discard = async () => {
    setBusy("discard");
    const ok = await actions.run(
      () =>
        supabase
          .from("notebook_entries")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", value.id)
          .eq("business_id", actions.businessId),
      t("notebook.discarded"),
    );
    if (ok) {
      await refreshNotebook();
      onDone(value.id);
    }
    setBusy(null);
  };

  return (
    <form
      className="space-y-4 rounded-[20px] border border-border bg-background p-4 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <fieldset disabled={busy !== null} className="space-y-4">
        <div className="relative">
          <Field
            label={t("notebook.customerName")}
            value={value.customer_name}
            maxLength={120}
            onChange={(event) => update("customer_name", event.target.value)}
            error={errors["customer_name"]}
            placeholder={t("notebook.customerPlaceholder")}
          />
          <Uncertain show={uncertain("customer_name")} label={uncertainLabel} />
        </div>

        {(value.customer_name.trim() || customer) && (
          <div className="space-y-2">
            <SelectField
              label={t("notebook.matchedCustomer")}
              value={customer?.id ?? ""}
              onChange={(event) => {
                const selected = customers.find((item) => item.id === event.target.value) ?? null;
                setValue((current) => ({
                  ...current,
                  customer_id: selected?.id ?? null,
                  customer_name: selected?.name ?? current.customer_name,
                  uncertain_fields: current.uncertain_fields.filter((field) => field !== "customer_name"),
                }));
              }}
            >
              <option value="">{t("notebook.noMatch")}</option>
              {customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </SelectField>
            {!customer && value.customer_name.trim() && (
              <Btn onClick={() => void addCustomer()} loading={busy === "customer"}>
                <UserPlus className="size-4" />{t("notebook.addCustomer")}
              </Btn>
            )}
          </div>
        )}

        <div className="relative">
          <AmountField
            label={t("ledger.amount")}
            value={value.amount}
            onChange={(next) => update("amount", next)}
            error={errors["amount"]}
          />
          <Uncertain show={uncertain("amount")} label={uncertainLabel} />
        </div>

        <div className="relative">
          <SelectField
            label={t("ledger.type")}
            value={value.type}
            onChange={(event) => update("type", event.target.value as NotebookDraft["type"])}
          >
            {(["udhar_diya", "paisa_mila", "sale", "kharcha"] as const).map((type) => (
              <option key={type} value={type}>{t(`notebook.types.${type}`)}</option>
            ))}
          </SelectField>
          <Uncertain show={uncertain("type")} label={uncertainLabel} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="relative">
            <Field
              label={t("ledger.date")}
              type="date"
              value={value.date}
              max="2100-12-31"
              onChange={(event) => update("date", event.target.value)}
              error={errors["date"]}
            />
            <Uncertain show={uncertain("date")} label={uncertainLabel} />
          </div>
          <div className="relative">
            <Field
              label={`${t("ledger.dueDate")} (${t("common.optional")})`}
              type="date"
              value={value.due_date}
              min={value.date}
              onChange={(event) => update("due_date", event.target.value)}
              error={errors["due_date"]}
              hint={value.type === "udhar_diya" ? t("ledger.dueHint") : ""}
            />
            <Uncertain show={uncertain("due_date")} label={uncertainLabel} />
          </div>
        </div>

        <div className="relative">
          <TextAreaField
            label={t("ledger.note")}
            value={value.note}
            maxLength={500}
            onChange={(event) => update("note", event.target.value)}
          />
          <Uncertain show={uncertain("note")} label={uncertainLabel} />
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-2">
        <Btn type="submit" variant="primary" loading={busy === "save"} disabled={busy !== null}>
          <Check className="size-4" />{t("common.save")}
        </Btn>
        <Btn variant="danger" loading={busy === "discard"} disabled={busy !== null} onClick={() => void discard()}>
          <Trash2 className="size-4" />{t("notebook.discard")}
        </Btn>
      </div>
    </form>
  );
}
