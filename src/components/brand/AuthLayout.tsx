import type { ReactNode } from "react";
import { BrandBlobs, Logo } from "./Logo";
import { LangToggle, ThemeToggle } from "./PrefToggles";

export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string | undefined; children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4 py-10">
      <BrandBlobs />
      <div className="absolute end-4 top-4 z-10 flex items-center gap-2">
        <LangToggle />
        <ThemeToggle />
      </div>
      <div className="relative z-[1] w-full max-w-md animate-fade-up rounded-[20px] border border-border bg-card p-6 shadow-soft sm:p-8">
        <Logo className="mx-auto mb-6 w-52" />
        <h1 className="text-center text-2xl font-semibold tracking-tight text-forest dark:text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-center text-sm text-muted-foreground">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

export function OrDivider({ label }: { label: string }) {
  return (
    <div className="my-5 flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {label}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}
