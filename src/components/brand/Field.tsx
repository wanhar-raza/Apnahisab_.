import { useId, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/prefs";

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | undefined; hint?: string };

export function Field({ label, error, hint, className, id, ...rest }: Props) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={fid} className="text-sm font-medium text-foreground">{label}</label>
      <input
        id={fid}
        aria-invalid={!!error}
        aria-describedby={error ? `${fid}-err` : undefined}
        className={cn(
          "h-12 w-full rounded-xl border border-input bg-card px-3.5 text-base text-foreground outline-hidden transition-shadow placeholder:text-muted-foreground/70 focus:border-ring focus:ring-3 focus:ring-ring/25",
          error && "border-destructive focus:ring-destructive/20",
        )}
        {...rest}
      />
      {error ? (
        <p id={`${fid}-err`} className="text-sm text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function passwordScore(pw: string): number {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) s++;
  return s;
}

export function PasswordField({ label, error, value, showStrength, onChange, autoComplete }: {
  label: string; error?: string | undefined; value: string; showStrength?: boolean; onChange: (v: string) => void; autoComplete?: string;
}) {
  const t = useT();
  const id = useId();
  const [show, setShow] = useState(false);
  const score = passwordScore(value);
  const labels = ["weak", "weak", "fair", "good", "strong"] as const;
  const colors = ["bg-destructive", "bg-destructive", "bg-warning", "bg-emerald", "bg-forest dark:bg-mint"];
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          className={cn(
            "h-12 w-full rounded-xl border border-input bg-card pe-12 ps-3.5 text-base outline-hidden focus:border-ring focus:ring-3 focus:ring-ring/25",
            error && "border-destructive",
          )}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t("auth.hidePassword") : t("auth.showPassword")}
          className="absolute end-1 top-1 inline-flex size-10 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          {show ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
        </button>
      </div>
      {showStrength && value.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", i <= score ? colors[score] : "bg-muted")} />
            ))}
          </div>
          <span className="text-xs text-muted-foreground">{t(`auth.strength.${labels[score]}`)}</span>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function PrimaryButton({ className, children, loading, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn(
        "inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-primary px-5 text-base font-semibold text-primary-foreground shadow-soft transition-all duration-200 hover:brightness-105 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60",
        className,
      )}
    >
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}
