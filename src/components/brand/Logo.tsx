import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export function Logo({ className, onDark }: { className?: string; onDark?: boolean }) {
  const { theme } = usePrefs();
  const dark = onDark ?? theme === "dark";
  return (
    <img
      src={dark ? "/brand/apnahisab-logo-luxury-dark.svg" : "/brand/apnahisab-logo-luxury-light.svg"}
      alt="ApnaHisab — Apna Hisab, Asaan Tareeqay Se"
      className={cn("h-auto select-none", className)}
      draggable={false}
    />
  );
}

export function LogoIcon({ className }: { className?: string }) {
  return <img src="/brand/apnahisab-app-icon.svg" alt="ApnaHisab" className={cn("select-none", className)} />;
}

export function BrandBlobs() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="blob -start-24 -top-24 size-80 bg-mint" />
      <div className="blob -end-24 -top-16 size-72 bg-sky" />
      <div className="blob -bottom-28 -start-10 size-72 bg-sky" />
      <div className="blob -bottom-24 -end-20 size-80 bg-mint opacity-40" />
    </div>
  );
}
