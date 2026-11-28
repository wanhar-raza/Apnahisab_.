import { Moon, Sun } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = usePrefs();
  return (
    <div role="group" aria-label={t("common.language")} className={cn("inline-flex rounded-xl border border-border bg-card p-0.5 text-sm", className)}>
      {(["en", "ur"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={cn(
            "min-h-9 rounded-[10px] px-3 font-medium transition-colors duration-200",
            lang === l ? "bg-forest text-white dark:bg-emerald" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l === "en" ? "EN" : "اردو"}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme, t } = usePrefs();
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={t("shell.toggleTheme")}
      className={cn("inline-flex size-10 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-accent", className)}
    >
      {theme === "dark" ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
    </button>
  );
}
