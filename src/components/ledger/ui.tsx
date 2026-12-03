import { useId, useState, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Info, Plus, X, type LucideIcon } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePrefs, useT } from "@/lib/prefs";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";

const inputCls = "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base text-foreground outline-hidden transition-shadow placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/25 disabled:opacity-60";

export function Btn({ variant = "outline", className, loading, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "outline" | "danger" | "ghost"; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all duration-200 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60",
        variant === "primary" && "bg-gradient-primary text-white shadow-soft hover:brightness-105",
        variant === "outline" && "border border-border bg-card text-foreground hover:bg-accent",
        variant === "danger" && "bg-destructive text-white hover:brightness-105",
        variant === "ghost" && "text-muted-foreground hover:bg-accent hover:text-foreground",
        className,
      )}
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current/40 border-t-current" />}
      {children}
    </button>
  );
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <bdi className={cn("tabular-nums", className)}>{formatPKR(value)}</bdi>;
}

export function Toolbar({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
      <p className="min-w-0 text-sm text-muted-foreground">{hint}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function SummaryStrip({ items }: { items: { label: string; value: ReactNode; tone?: string }[] }) {
  return (
    <div className={cn("grid gap-3", items.length === 2 ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-3")}>
      {items.map((it) => (
        <div key={it.label} className="rounded-[20px] border border-border bg-card p-4 shadow-card">
          <p className="truncate text-sm text-muted-foreground">{it.label}</p>
          <p className={cn("mt-1 truncate text-xl font-bold", it.tone)}>{it.value}</p>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-dashed border-border bg-card px-6 py-14 text-center">
      <span className="relative inline-flex size-20 items-center justify-center rounded-full bg-accent text-forest dark:text-mint">
        <Icon className="size-9" />
        <span aria-hidden className="absolute -end-1 -top-1 size-5 rounded-full bg-gold/70" />
        <span aria-hidden className="absolute -bottom-1 start-1 size-3 rounded-full bg-mint" />
      </span>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-[20px] bg-muted" />)}
      </div>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted" />)}
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return <EmptyState icon={AlertTriangle} title={t("common.error")} action={<Btn onClick={onRetry}>{t("common.tryAgain")}</Btn>} />;
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} className={cn("h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors duration-200", active ? "border-emerald bg-emerald text-white" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
      {children}
    </button>
  );
}

export function StatusPill({ tone, children }: { tone: "green" | "amber" | "red" | "grey" | "blue"; children: ReactNode }) {
  const tones = {
    green: "bg-emerald/15 text-forest dark:text-mint",
    amber: "bg-warning/20 text-foreground",
    red: "bg-destructive/12 text-destructive",
    grey: "bg-muted text-muted-foreground",
    blue: "bg-info/12 text-info",
  };
  return <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}

export function Notice({ tone = "warning", children }: { tone?: "warning" | "info"; children: ReactNode }) {
  const Icon = tone === "warning" ? AlertTriangle : Info;
  return (
    <p role="status" className={cn("flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm", tone === "warning" ? "border-warning/50 bg-warning/10" : "border-info/40 bg-info/10")}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warning" ? "text-warning" : "text-info")} />
      <span>{children}</span>
    </p>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  const t = useT();
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-3 print:hidden">
      <Btn aria-label={t("ledger.prev")} disabled={page <= 1} onClick={() => onPage(page - 1)} className="size-11 px-0"><ChevronLeft className="size-5 rtl:rotate-180" /></Btn>
      <span className="text-sm text-muted-foreground">{t("ledger.pageOf", { page, pages })}</span>
      <Btn aria-label={t("ledger.nextPage")} disabled={page >= pages} onClick={() => onPage(page + 1)} className="size-11 px-0"><ChevronRight className="size-5 rtl:rotate-180" /></Btn>
    </div>
  );
}

/** Drawer on desktop (on the reading-end side), full screen on mobile. */
export function FormSheet({ open, onClose, title, description, children, footer }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  const { dir, t } = usePrefs();
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={dir === "rtl" ? "left" : "right"} className="flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-md [&>button]:hidden">
        <SheetHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-border px-5 py-4 text-start">
          <div className="min-w-0">
            <SheetTitle className="truncate text-start text-forest dark:text-foreground">{title}</SheetTitle>
            <SheetDescription className={cn("text-start", !description && "sr-only")}>{description ?? title}</SheetDescription>
          </div>
          <button type="button" onClick={onClose} aria-label={t("common.cancel")} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent"><X className="size-5" /></button>
        </SheetHeader>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="grid gap-2 border-t border-border px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </SheetContent>
    </Sheet>
  );
}

function FieldWrap({ id, label, error, hint, children }: { id: string; label: string; error?: string | undefined; hint?: string | undefined; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">{label}</label>
      {children}
      {error ? <p className="text-sm text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function AmountField({ label, value, onChange, error, hint, autoFocus }: { label: string; value: string; onChange: (v: string) => void; error?: string | undefined; hint?: string | undefined; autoFocus?: boolean }) {
  const id = useId();
  return (
    <FieldWrap id={id} label={label} error={error} hint={hint}>
      <div dir="ltr" className={cn("flex h-16 items-center gap-2 rounded-xl border border-input bg-card px-4 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25", error && "border-destructive")}>
        <span className="text-xl font-semibold text-muted-foreground">Rs</span>
        <input id={id} inputMode="decimal" autoComplete="off" autoFocus={autoFocus} placeholder="0" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))} aria-invalid={!!error} className="h-full min-w-0 flex-1 bg-transparent text-3xl font-bold tabular-nums outline-hidden placeholder:text-muted-foreground/40" />
      </div>
    </FieldWrap>
  );
}

export function SelectField({ label, error, hint, children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string | undefined; hint?: string | undefined }) {
  const id = useId();
  return (
    <FieldWrap id={id} label={label} error={error} hint={hint}>
      <select id={id} {...rest} aria-invalid={!!error} className={cn(inputCls, error && "border-destructive", className)}>{children}</select>
    </FieldWrap>
  );
}

export function TextAreaField({ label, error, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string | undefined }) {
  const id = useId();
  return (
    <FieldWrap id={id} label={label} error={error}>
      <textarea id={id} rows={2} {...rest} className={cn(inputCls, "h-auto py-3")} />
    </FieldWrap>
  );
}

/** A dropdown with a "+" that adds a new option in place (new category, new customer, new supplier). */
export function SelectWithAdd({ label, value, onChange, options, placeholder, addLabel, onAdd, error, disabled }: {
  label: string; value: string; onChange: (id: string) => void; options: { id: string; name: string }[]; placeholder: string; addLabel: string;
  onAdd: (name: string) => Promise<string | null>; error?: string | undefined; disabled?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async () => {
    const clean = name.trim().slice(0, 120);
    if (!clean) return;
    setBusy(true);
    const newId = await onAdd(clean);
    setBusy(false);
    if (!newId) return;
    onChange(newId);
    setName("");
    setAdding(false);
  };
  return (
    <FieldWrap id={id} label={label} error={error}>
      {adding ? (
        <div className="flex gap-2">
          <input id={id} autoFocus value={name} maxLength={120} placeholder={addLabel} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} className={inputCls} />
          <Btn variant="primary" loading={busy} onClick={() => void add()} aria-label={t("common.save")} className="size-12 px-0"><Check className="size-5" /></Btn>
          <Btn onClick={() => setAdding(false)} aria-label={t("common.cancel")} className="size-12 px-0"><X className="size-5" /></Btn>
        </div>
      ) : (
        <div className="flex gap-2">
          <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} className={cn(inputCls, error && "border-destructive")}>
            <option value="">{placeholder}</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          {!disabled && <Btn onClick={() => setAdding(true)} aria-label={addLabel} title={addLabel} className="size-12 px-0"><Plus className="size-5" /></Btn>}
        </div>
      )}
    </FieldWrap>
  );
}

export function Segmented<T extends string>({ label, value, onChange, options, disabled }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; disabled?: boolean }) {
  return (
    <fieldset className="space-y-1.5" disabled={disabled}>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn("min-h-12 rounded-xl border px-2 py-2 text-sm font-semibold transition-colors duration-200 disabled:opacity-60", value === o.value ? "border-emerald bg-emerald/12 text-forest dark:text-mint" : "border-border bg-card text-muted-foreground")}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
