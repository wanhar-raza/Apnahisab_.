import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Bell, Home, LogOut, Menu, Mic, Plus, TrendingDown, TrendingUp, Users, HandCoins, Truck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LogoIcon } from "@/components/brand/Logo";
import { LangToggle, ThemeToggle } from "@/components/brand/PrefToggles";
import { usePrefs } from "@/lib/prefs";
import { useCurrentBusiness } from "@/lib/current-business";
import { profileQuery } from "@/lib/business";
import { BusinessSwitcher } from "./BusinessSwitcher";
import { NAV } from "./nav";
import { cn } from "@/lib/utils";

function Wordmark() {
  return (
    <span className="font-display text-xl font-semibold tracking-tight" dir="ltr">
      <span className="text-[#FAF8F3]">Apna</span>
      <span className="text-gold">Hisab</span>
    </span>
  );
}

function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  };
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join("") || "?";
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, dir } = usePrefs();
  const { business } = useCurrentBusiness();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { data: profile } = useQuery(profileQuery);
  const logout = useLogout();
  const [plusOpen, setPlusOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const { data: unread = 0 } = useQuery({
    queryKey: ["unread", business.id],
    queryFn: async () => {
      const { count } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("business_id", business.id)
        .is("read_at", null)
        .is("deleted_at", null);
      return count ?? 0;
    },
  });

  const current = NAV.find((n) => pathname === n.to || pathname.startsWith(`${n.to}/`));
  const title = current ? t(`nav.${current.key}`) : t("app.name");
  const displayName = profile?.full_name || profile?.email || "";

  const quick = [
    { to: "/income", label: t("shell.addIncome"), icon: TrendingUp, tone: "text-income" },
    { to: "/expenses", label: t("shell.addExpense"), icon: TrendingDown, tone: "text-expense" },
    { to: "/customers", label: t("shell.receivePayment"), icon: HandCoins, tone: "text-income" },
    { to: "/suppliers", label: t("shell.paySupplier"), icon: Truck, tone: "text-expense" },
    { to: "/notebook", label: t("shell.speakNotebook"), icon: Mic, tone: "text-forest dark:text-mint" },
  ] as const;

  const tabs = [
    { to: "/dashboard", label: t("nav.home"), icon: Home },
    { to: "/income", label: t("nav.income"), icon: TrendingUp },
    { to: "/expenses", label: t("nav.expenses"), icon: TrendingDown },
    { to: "/customers", label: t("nav.customers"), icon: Users },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      {/* Sidebar: icon rail on tablet, full on desktop */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[72px] flex-col bg-sidebar text-sidebar-foreground md:flex lg:w-[260px]">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-5">
          <LogoIcon className="size-10 shrink-0" />
          <span className="hidden lg:inline"><Wordmark /></span>
        </div>
        <div className="px-3">
          <div className="hidden lg:block"><BusinessSwitcher /></div>
          <div className="lg:hidden"><BusinessSwitcher compact /></div>
        </div>
        <nav aria-label={t("nav.menu")} className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {NAV.map((n) => {
            const active = current?.to === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                title={t(`nav.${n.key}`)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-full px-3.5 text-sm font-medium transition-colors duration-200 max-lg:justify-center max-lg:px-0",
                  active ? "bg-emerald text-white shadow-soft" : "text-white/75 hover:bg-white/10 hover:text-white",
                )}
              >
                <n.icon className="size-5 shrink-0" />
                <span className="hidden truncate lg:inline">{t(`nav.${n.key}`)}</span>
                {n.key === "notifications" && unread > 0 && (
                  <span className="ms-auto hidden rounded-full bg-expense px-2 text-xs text-white lg:inline">{unread}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <div className="flex items-center gap-3 max-lg:flex-col">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-gold/20 text-xs font-semibold text-gold">{initials(displayName)}</span>
            <span className="hidden min-w-0 flex-1 truncate text-sm lg:block">{displayName}</span>
            <button type="button" onClick={() => void logout()} aria-label={t("nav.logout")} title={t("nav.logout")} className="inline-flex size-9 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
              <LogOut className="size-4.5 rtl:rotate-180" />
            </button>
          </div>
        </div>
      </aside>

      <div className="md:ps-[72px] lg:ps-[260px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur-md lg:px-8">
          <LogoIcon className="size-9 md:hidden" />
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold text-forest dark:text-foreground">{title}</h1>
          <LangToggle />
          <ThemeToggle />
          <Link to="/notifications" aria-label={t("nav.notifications")} className="relative inline-flex size-10 items-center justify-center rounded-xl border border-border bg-card hover:bg-accent">
            <Bell className="size-4.5" />
            {unread > 0 && <span className="absolute end-1.5 top-1.5 size-2.5 rounded-full bg-expense ring-2 ring-card" />}
          </Link>
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger aria-label={t("shell.account")} className="hidden size-10 items-center justify-center rounded-full bg-forest text-xs font-semibold text-gold sm:inline-flex">
              {initials(displayName)}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
              <DropdownMenuLabel className="truncate">{displayName}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild><Link to="/settings">{t("nav.settings")}</Link></DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void logout()} className="text-destructive">{t("nav.logout")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-5 md:pb-10 lg:px-8">{children}</main>
      </div>

      {/* Mobile tab bar */}
      <nav aria-label={t("nav.menu")} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {tabs.map((tab) => {
          const active = current?.to === tab.to;
          return (
            <Link key={tab.to} to={tab.to} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", active ? "text-emerald" : "text-muted-foreground")}>
              <tab.icon className="size-5" />
              {tab.label}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMoreOpen(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
          <Menu className="size-5" />
          {t("nav.more")}
        </button>
      </nav>

      <button
        type="button"
        onClick={() => setPlusOpen(true)}
        aria-label={t("shell.quickAdd")}
        className="fixed bottom-20 end-4 z-30 inline-flex size-14 items-center justify-center rounded-full bg-gradient-primary text-white shadow-soft transition-transform active:scale-95 md:hidden"
      >
        <Plus className="size-7" />
      </button>

      <Sheet open={plusOpen} onOpenChange={setPlusOpen}>
        <SheetContent side="bottom" className="rounded-t-[20px] pb-8">
          <SheetHeader><SheetTitle>{t("shell.quickAdd")}</SheetTitle></SheetHeader>
          <div className="grid gap-2 px-4">
            {quick.map((q) => (
              <Link key={q.label} to={q.to} onClick={() => setPlusOpen(false)} className="flex h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 font-medium hover:bg-accent">
                <q.icon className={cn("size-5", q.tone)} />
                {q.label}
              </Link>
            ))}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-[20px] pb-8">
          <SheetHeader><SheetTitle>{t("nav.more")}</SheetTitle></SheetHeader>
          <div className="space-y-4 px-4">
            <BusinessSwitcher onDark={false} />
            <div className="grid grid-cols-3 gap-2">
              {NAV.filter((n) => !tabs.some((x) => x.to === n.to)).map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setMoreOpen(false)} className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-3 text-center text-xs font-medium hover:bg-accent">
                  <n.icon className="size-5 text-forest dark:text-mint" />
                  {t(`nav.${n.key}`)}
                </Link>
              ))}
            </div>
            <button type="button" onClick={() => void logout()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border font-medium text-destructive">
              <LogOut className="size-4 rtl:rotate-180" /> {t("nav.logout")}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
