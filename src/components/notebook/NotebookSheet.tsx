import { useEffect, useState } from "react";
import { WandSparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLedger } from "@/lib/ledger-data";
import { useCurrentBusiness } from "@/lib/current-business";
import { extractNotebookEntries, karachiToday, notebookAIErrorCode, type NotebookAIEntry, type NotebookDraft } from "@/lib/notebook";
import { useNotebookEntries } from "@/lib/notebook-data";
import { useT } from "@/lib/prefs";
import { Btn, FormSheet, Notice, TextAreaField } from "@/components/ledger/ui";
import { NotebookDraftCard } from "./NotebookDraftCard";

export type NotebookSession = {
  id: number;
  text: string;
  drafts: NotebookDraft[] | null;
};

export function NotebookSheet({ session, onClose }: { session: NotebookSession; onClose: () => void }) {
  const t = useT();
  const { business } = useCurrentBusiness();
  const { customers } = useLedger();
  const notebookRefresh = useNotebookRefresh();
  const [text, setText] = useState(session.text);
  const [drafts, setDrafts] = useState<NotebookDraft[] | null>(session.drafts);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    if (drafts?.length === 0) onClose();
  }, [drafts, onClose]);

  const extract = async () => {
    const clean = text.trim();
    if (!clean) {
      setErrorKey("emptyText");
      return;
    }
    if (!navigator.onLine) {
      setErrorKey("offline");
      return;
    }
    setBusy(true);
    setErrorKey(null);

    let extracted: NotebookAIEntry[];
    try {
      extracted = await extractNotebookEntries(clean, karachiToday());
    } catch (error) {
      const code = notebookAIErrorCode(error);
      setErrorKey(code === "invalidOutput" ? "nothingUnderstood" : code);
      setBusy(false);
      return;
    }
    if (extracted.length === 0) {
      setErrorKey("nothingUnderstood");
      setBusy(false);
      return;
    }

    const { data: inserted, error } = await supabase
      .from("notebook_entries")
      .insert(extracted.map((entry) => ({
        business_id: business.id,
        raw_transcript: clean,
        customer_name: entry.customer_name,
        amount: entry.amount,
        entry_type: entry.type,
        entry_date: entry.date,
        due_date: entry.due_date,
        note: entry.note,
        status: "draft",
      })))
      .select("id");

    if (error) {
      setErrorKey("draftCreateFailed");
      setBusy(false);
      return;
    }
    const nextDrafts = inserted.flatMap((row, index) => {
      const entry = extracted[index];
      if (!entry) return [];
      return [{
        id: row.id,
        customer_name: entry.customer_name ?? "",
        customer_id: null,
        amount: entry.amount === null ? "" : String(entry.amount),
        type: entry.type,
        date: entry.date,
        due_date: entry.due_date ?? "",
        note: entry.note,
        uncertain_fields: entry.uncertain_fields,
      }];
    });
    await notebookRefresh();
    setDrafts(nextDrafts);
    setBusy(false);
  };

  return (
    <FormSheet
      open
      onClose={() => { if (!busy) onClose(); }}
      title={drafts ? t("notebook.reviewTitle") : t("notebook.typeTitle")}
      description={drafts ? t("notebook.reviewSub") : t("notebook.typeSub")}
      footer={drafts === null ? (
        <Btn variant="primary" loading={busy} onClick={() => void extract()} disabled={!text.trim()} className="h-12">
          <WandSparkles className="size-4" />{t("notebook.extract")}
        </Btn>
      ) : undefined}
    >
      {drafts === null ? (
        <>
          <TextAreaField
            label={t("notebook.textLabel")}
            value={text}
            onChange={(event) => { setText(event.target.value); setErrorKey(null); }}
            placeholder={t("notebook.textPlaceholder")}
            rows={7}
            maxLength={4000}
            autoFocus
            disabled={busy}
          />
          <p className="text-xs text-muted-foreground">{t("notebook.privacyHint")}</p>
          {errorKey && <Notice>{t(`notebook.errors.${errorKey}`)}</Notice>}
        </>
      ) : (
        <>
          <Notice tone="info">{t("notebook.draftHint")}</Notice>
          {drafts.map((draft) => (
            <NotebookDraftCard
              key={draft.id}
              draft={draft}
              customers={customers}
              refreshNotebook={notebookRefresh}
              onDone={(id) => setDrafts((current) => current?.filter((item) => item.id !== id) ?? null)}
            />
          ))}
        </>
      )}
    </FormSheet>
  );
}

// Kept as a small hook so the sheet and each draft invalidate the identical business-scoped query.
function useNotebookRefresh() {
  const { refresh } = useNotebookEntries();
  return refresh;
}
