import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3, CheckCircle2, Circle, HandCoins, LineChart, Mic, PieChart, Receipt, Scale, TrendingDown, TrendingUp, Truck, Users, Wallet, type LucideIcon } from "lucide-react";
import { useCurrentBusiness } from "@/lib/current-business";
import { profileQuery } from "@/lib/business";
import { usePrefs } from "@/lib/prefs";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/dashboard")({
  head: () => ({ meta: [
    { title: "Dashboard — ApnaHisab" },
    { name: "description", content: "View your business overview, cash and bookkeeping shortcuts in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Dashboard — ApnaHisab" },
    { property: "og:description", content: "View your business overview, cash and bookkeeping shortcuts in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Dashboard,
});

const PERIODS = ["today", "week", "month", "year", "custom"] as const;
type To = "/income" | "/expenses" | "/reports" | "/cash" | "/customers" | "/suppliers";

function Dashboard() {
  const { t } = usePrefs();
  const { business } = useCurrentBusiness();
  const { data: profile } = useQuery(profileQuery);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>("month");
  const firstName = (profile?.full_name || profile?.email || "").split(/[\s@]/)[0] ?? "";

  // Step 1 shell: nothing has been recorded yet, so every total is 0 and cash is the opening cash.
  const stats: { key: string; label: string; value: number; icon: LucideIcon; tone: string; to: To; hint?: string }[] = [
    { key: "income", label: t("dashboard.totalIncome"), value: 0, icon: TrendingUp, tone: "text-income", to: "/income" },
    { key: "expenses", label: t("dashboard.totalExpenses"), value: 0, icon: TrendingDown, tone: "text-expense", to: "/expenses" },
    { key: "profit", label: t("dashboard.netProfit"), value: 0, icon: Scale, tone: "text-income", to: "/reports", hint: t("dashboard.profitHint") },
    { key: "cash", label: t("dashboard.cashBalance"), value: Number(business.opening_cash), icon: Wallet, tone: "text-foreground", to: "/cash" },
    { key: "recv", label: t("dashboard.receivables"), value: 0, icon: Users, tone: "text-foreground", to: "/customers" },
    { key: "pay", label: t("dashboard.payables"), value: 0, icon: Truck, tone: "text-foreground", to: "/suppliers" },
  ];

  const quick = [
    { to: "/income", label: t("shell.addIncome"), icon: ArrowUpRight },
    { to: "/expenses", label: t("shell.addExpense"), icon: ArrowDownRight },
    { to: "/customers", label: t("shell.receivePayment"), icon: HandCoins },
    { to: "/suppliers", label: t("shell.paySupplier"), icon: Truck },
    { to: "/notebook", label: t("shell.speakNotebook"), icon: Mic },
  ] as const;

  const checks = [
    { to: "/income", label: t("dashboard.gs.income") },
    { to: "/expenses", label: t("dashboard.gs.expense") },
    { to: "/customers", label: t("dashboard.gs.customer") },
    { to: "/notebook", label: t("dashboard.gs.mic") },
  ] as const;

  return (
    <div className="animate-fade-up space-y-6">
      <section className="relative overflow-hidden rounded-[20px] border border-border bg-card p-5 shadow-card sm:p-6">
        <div aria-hidden className="blob -end-16 -top-20 size-56 bg-mint opacity-40" />
        <div aria-hidden className="blob -bottom-24 end-40 size-48 bg-sky opacity-40" />
        <div className="relative">
          <h2 className="text-2xl font-semibold text-forest dark:text-foreground">{t("dashboard.greeting", { name: firstName })}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{business.name}</p>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group">
            {PERIODS.map((p) => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={cn("h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors duration-200", period === p ? "border-emerald bg-emerald text-white" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
                {t(`dashboard.periods.${p}`)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        {stats.map((s) => (
          <Link key={s.key} to={s.to} className="group rounded-[20px] border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm text-muted-foreground">{s.label}</span>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent"><s.icon className={cn("size-4.5", s.tone)} /></span>
            </div>
            <p className={cn("mt-3 truncate text-start text-xl font-bold sm:text-2xl", s.tone)}><bdi>{formatPKR(s.value)}</bdi></p>
            <p className="mt-1 text-xs text-muted-foreground">{s.hint ?? `— ${t("dashboard.vsPrev")}`}</p>
          </Link>
        ))}
      </section>

      <section className="rounded-[20px] border border-gold/50 bg-card p-5 shadow-card sm:p-6">
        <h3 className="text-lg font-semibold">{t("dashboard.getStarted")}</h3>
        <p className="text-sm text-muted-foreground">{t("dashboard.getStartedSub")}</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label}>
              <Link to={c.to} className="flex h-12 items-center gap-3 rounded-xl border border-border px-4 text-sm font-medium hover:bg-accent">
                <Circle className="size-5 text-muted-foreground" />
                {c.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="hidden md:block">
        <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{t("dashboard.quickActions")}</h3>
        <div className="flex flex-wrap gap-2">
          {quick.map((q, i) => (
            <Link key={q.label} to={q.to} className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all", i === 0 ? "bg-gradient-primary text-white shadow-soft hover:brightness-105" : "border border-border bg-card hover:bg-accent")}>
              <q.icon className="size-4" /> {q.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <EmptyCard title={t("dashboard.incomeVsExpense")} icon={BarChart3} text={t("dashboard.noData")} />
        <EmptyCard title={t("dashboard.byCategory")} icon={PieChart} text={t("dashboard.noData")} />
        <EmptyCard title={t("dashboard.profitTrend")} icon={LineChart} text={t("dashboard.noData")} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <EmptyCard title={t("dashboard.toReceive")} icon={CheckCircle2} text={t("dashboard.noDues")} />
        <EmptyCard title={t("dashboard.toPay")} icon={CheckCircle2} text={t("dashboard.noDues")} />
      </section>

      <section className="rounded-[20px] border border-border bg-card p-5 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{t("dashboard.recent")}</h3>
          <Link to="/transactions" className="text-sm font-medium text-forest hover:underline dark:text-mint">{t("dashboard.viewAll")}</Link>
        </div>
        <div className="flex flex-col items-center py-10 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-accent text-forest dark:text-mint"><Receipt className="size-6" /></span>
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">{t("dashboard.noTransactions")}</p>
        </div>
      </section>
    </div>
  );
}

function EmptyCard({ title, icon: Icon, text }: { title: string; icon: LucideIcon; text: string }) {
  return (
    <div className="rounded-[20px] border border-border bg-card p-5 shadow-card">
      <h3 className="font-semibold">{title}</h3>
      <div className="flex flex-col items-center py-8 text-center text-muted-foreground">
        <Icon className="size-8 opacity-50" />
        <p className="mt-2 text-sm">{text}</p>
      </div>
    </div>
  );
}
