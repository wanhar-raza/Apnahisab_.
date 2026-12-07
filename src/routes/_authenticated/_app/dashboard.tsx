import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart as ProfitLineChart, Pie, PieChart as ExpensePieChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BadgeChip } from "@/components/ledger/BadgeChip";
import { ListSkeleton, LoadError, Money, StatusPill } from "@/components/ledger/ui";
import { useCash, useLedger, usePartySummaries } from "@/lib/ledger-data";
import { addDays, daysBetween, periodTotals, todayISO, type PartySummary } from "@/lib/ledger";
import { formatDate, periodRange } from "@/lib/dates";
import { useNotebookEntries } from "@/lib/notebook-data";
import { validateListSearch, type ListSearch } from "@/lib/quick-add";
import { ArrowDownRight, ArrowUpRight, BarChart3, CheckCircle2, Circle, HandCoins, LineChart, Mic, PieChart, Receipt, Scale, TrendingDown, TrendingUp, Truck, Users, Wallet, type LucideIcon } from "lucide-react";
import { useCurrentBusiness } from "@/lib/current-business";
import { profileQuery } from "@/lib/business";
import { usePrefs } from "@/lib/prefs";
import { formatPKR } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/dashboard")({
  validateSearch: validateListSearch,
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
  const { t, lang, dir } = usePrefs();
  const { business } = useCurrentBusiness();
  const { data: profile } = useQuery(profileQuery);
  const ledger = useLedger();
  const customerSummaries = usePartySummaries("customer");
  const supplierSummaries = usePartySummaries("supplier");
  const cash = useCash();
  const notebook = useNotebookEntries();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const period = PERIODS.find((p) => p === search.filter) ?? "month";
  const today = todayISO();
  const monthRange = periodRange("month", today);
  const range = period === "custom"
    ? { from: validDate(search.from) ? search.from : monthRange.from, to: validDate(search.to) ? search.to : monthRange.to }
    : periodRange(period, today);
  const invalidRange = range.from > range.to;
  const changeSearch = (patch: ListSearch) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }) });
  const totals = periodTotals(ledger.data, range.from, range.to);
  const previousTo = addDays(range.from, -1);
  const previousFrom = addDays(range.from, -(daysBetween(range.from, range.to) + 1));
  const previous = periodTotals(ledger.data, previousFrom, previousTo);
  const percentage = (value: number, before: number) => {
    if (before === 0) return "—";
    const delta = (value - before) / Math.abs(before);
    return new Intl.NumberFormat(lang === "ur" ? "ur-PK" : "en-GB", { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" }).format(delta);
  };
  const receivables = customerSummaries.summaries.reduce((sum, p) => sum + Math.round(Math.max(0, p.balance) * 100), 0) / 100;
  const payables = supplierSummaries.summaries.reduce((sum, p) => sum + Math.round(Math.max(0, p.balance) * 100), 0) / 100;
  const dueCustomers = topDues(customerSummaries.summaries);
  const dueSuppliers = topDues(supplierSummaries.summaries);
  const monthly = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const date = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 6 + i, 1));
    const month = periodRange("month", date.toISOString().slice(0, 10));
    return {
      month: new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-GB", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date),
      ...periodTotals(ledger.data, month.from, month.to),
    };
  }), [ledger.data, today, lang]);
  const categoryData = useMemo(() => {
    const groups = new Map<string, number>();
    for (const expense of ledger.data.expenses) {
      if (expense.entry_date < range.from || expense.entry_date > range.to) continue;
      const key = expense.category_id ?? "uncategorized";
      groups.set(key, (groups.get(key) ?? 0) + Math.round(expense.amount * 100));
    }
    const names = new Map(ledger.categories.map((c) => [c.id, c.name]));
    return [...groups].sort((a, b) => b[1] - a[1]).map(([id, amount], i) => ({
      id, name: names.get(id) ?? t("dashboard.uncategorized"), amount: amount / 100, fill: `var(--chart-${i % 5 + 1})`,
    }));
  }, [ledger.data.expenses, ledger.categories, range.from, range.to, t]);
  const recent = useMemo(() => {
    const customers = new Map(ledger.customers.map((p) => [p.id, p.name]));
    const suppliers = new Map(ledger.suppliers.map((p) => [p.id, p.name]));
    return [
      ...ledger.data.incomes.map((r) => ({ id: `income-${r.id}`, date: r.entry_date, created: r.created_at, type: "income", description: r.description || customers.get(r.customer_id ?? "") || t("dashboard.types.income"), amount: r.amount, incoming: true, status: r.status === "pending" ? "pending" : null })),
      ...ledger.data.expenses.map((r) => ({ id: `expense-${r.id}`, date: r.entry_date, created: r.created_at, type: "expense", description: r.description || suppliers.get(r.supplier_id ?? "") || t("dashboard.types.expense"), amount: r.amount, incoming: false, status: r.status === "unpaid" ? "unpaid" : null })),
      ...ledger.data.customerPayments.map((r) => ({ id: `customer-${r.id}`, date: r.payment_date, created: r.created_at, type: "customerPayment", description: r.note || customers.get(r.party_id) || t("dashboard.types.customerPayment"), amount: r.amount, incoming: true, status: null })),
      ...ledger.data.supplierPayments.map((r) => ({ id: `supplier-${r.id}`, date: r.payment_date, created: r.created_at, type: "supplierPayment", description: r.note || suppliers.get(r.party_id) || t("dashboard.types.supplierPayment"), amount: r.amount, incoming: false, status: null })),
      ...ledger.data.adjustments.map((r) => ({ id: `adjustment-${r.id}`, date: r.adjustment_date, created: r.created_at, type: "adjustment", description: r.reason, amount: Math.abs(r.amount), incoming: r.amount >= 0, status: null })),
    ].sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created) || b.id.localeCompare(a.id)).slice(0, 10);
  }, [ledger.data, ledger.customers, ledger.suppliers, t]);
  const loading = ledger.isLoading || customerSummaries.isLoading || supplierSummaries.isLoading || notebook.isLoading;
  const error = ledger.isError || customerSummaries.isError || supplierSummaries.isError || notebook.isError;
  const retry = () => { ledger.refetch(); void notebook.refetch(); };
  const chartConfig = {
    income: { label: t("dashboard.totalIncome"), color: "var(--income)" },
    expenses: { label: t("dashboard.totalExpenses"), color: "var(--expense)" },
    profit: { label: t("dashboard.netProfit"), color: "var(--income)" },
    amount: { label: t("dashboard.totalExpenses"), color: "var(--expense)" },
  };
  const tooltip = <ChartTooltipContent dir={dir} formatter={(value, name, item) => <div className="flex w-full items-center justify-between gap-3"><span>{item.payload?.name ?? String(name)}</span><Money value={Number(value)} className="font-semibold" /></div>} />;
  const firstName = (profile?.full_name || profile?.email || "").split(/[\s@]/)[0] ?? "";

  const stats: { key: string; label: string; value: number; icon: LucideIcon; tone: string; to: To; change?: string }[] = [
    { key: "income", label: t("dashboard.totalIncome"), value: totals.income, icon: TrendingUp, tone: "text-income", to: "/income", change: percentage(totals.income, previous.income) },
    { key: "expenses", label: t("dashboard.totalExpenses"), value: totals.expenses, icon: TrendingDown, tone: "text-expense", to: "/expenses", change: percentage(totals.expenses, previous.expenses) },
    { key: "profit", label: t(totals.profit < 0 ? "dashboard.netLoss" : "dashboard.netProfit"), value: Math.abs(totals.profit), icon: Scale, tone: totals.profit < 0 ? "text-expense" : "text-income", to: "/reports", change: percentage(totals.profit, previous.profit) },
    { key: "cash", label: t("dashboard.cashBalance"), value: cash, icon: Wallet, tone: "text-foreground", to: "/cash" },
    { key: "recv", label: t("dashboard.receivables"), value: receivables, icon: Users, tone: "text-foreground", to: "/customers" },
    { key: "pay", label: t("dashboard.payables"), value: payables, icon: Truck, tone: "text-foreground", to: "/suppliers" },
  ];

  const quick = [
    { to: "/income", label: t("shell.addIncome"), icon: ArrowUpRight },
    { to: "/expenses", label: t("shell.addExpense"), icon: ArrowDownRight },
    { to: "/customers", label: t("shell.receivePayment"), icon: HandCoins },
    { to: "/suppliers", label: t("shell.paySupplier"), icon: Truck },
    { to: "/notebook", label: t("shell.speakNotebook"), icon: Mic },
  ] as const;

  const checks = [
    { to: "/income", label: t("dashboard.gs.income"), done: ledger.data.incomes.length > 0 },
    { to: "/expenses", label: t("dashboard.gs.expense"), done: ledger.data.expenses.length > 0 },
    { to: "/customers", label: t("dashboard.gs.customer"), done: ledger.customers.length > 0 },
    { to: "/notebook", label: t("dashboard.gs.mic"), done: notebook.entries.length > 0 },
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
              <button key={p} type="button" aria-pressed={period === p} onClick={() => changeSearch({ filter: p })} className={cn("h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors duration-200", period === p ? "border-emerald bg-emerald text-white" : "border-border bg-card text-muted-foreground hover:text-foreground")}>
                {t(`dashboard.periods.${p}`)}
              </button>
            ))}
          </div>
          {period === "custom" && <div className="mt-3 grid max-w-lg gap-3 sm:grid-cols-2">
            <label className="min-w-0 text-sm text-muted-foreground">{t("dashboard.fromDate")}<input type="date" value={range.from} max={range.to} onChange={(e) => changeSearch({ from: e.target.value })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-foreground" /></label>
            <label className="min-w-0 text-sm text-muted-foreground">{t("dashboard.toDate")}<input type="date" value={range.to} min={range.from} onChange={(e) => changeSearch({ to: e.target.value })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-foreground" /></label>
          </div>}
        </div>
      </section>

      {error ? <LoadError onRetry={retry} /> : loading ? <ListSkeleton rows={8} /> : invalidRange ? <p role="alert" className="rounded-xl border border-destructive/30 bg-card p-4 text-destructive">{t("dashboard.invalidRange")}</p> : <>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
        {stats.map((s) => (
          <Link key={s.key} to={s.to} className="group rounded-[20px] border border-border bg-card p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm text-muted-foreground">{s.label}</span>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent"><s.icon className={cn("size-4.5", s.tone)} /></span>
            </div>
            <p className={cn("mt-3 truncate text-start text-xl font-bold sm:text-2xl", s.tone)}><bdi>{formatPKR(s.value)}</bdi></p>
            {s.change !== undefined && <p className="mt-1 text-xs text-muted-foreground"><bdi>{s.change}</bdi> {t("dashboard.vsPrev")}</p>}
            {s.key === "profit" && <p className="mt-1 text-xs text-muted-foreground">{t("dashboard.profitHint")}</p>}
          </Link>
        ))}
      </section>

      {!checks.every((c) => c.done) && <section className="rounded-[20px] border border-gold/50 bg-card p-5 shadow-card sm:p-6">
        <h3 className="text-lg font-semibold">{t("dashboard.getStarted")}</h3>
        <p className="text-sm text-muted-foreground">{t("dashboard.getStartedSub")}</p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label}>
              <Link to={c.to} className="flex h-12 items-center gap-3 rounded-xl border border-border px-4 text-sm font-medium hover:bg-accent">
                {c.done ? <CheckCircle2 className="size-5 shrink-0 text-income" aria-label={t("dashboard.completed")} /> : <Circle className="size-5 shrink-0 text-muted-foreground" />}
                <span className={cn(c.done && "text-muted-foreground line-through")}>{c.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>}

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
        <ChartCard title={t("dashboard.incomeVsExpense")} subtitle={t("dashboard.lastSixMonths")}>
          {monthly.some((m) => m.income || m.expenses) ? <ClientOnly fallback={<ChartPlaceholder />}>
            <ChartContainer config={chartConfig} className="mt-4 h-60 w-full" dir="ltr" aria-label={t("dashboard.incomeVsExpense")}>
              <BarChart data={monthly} accessibilityLayer margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} reversed={dir === "rtl"} interval={0} tickMargin={8} />
                <YAxis orientation={dir === "rtl" ? "right" : "left"} tickLine={false} axisLine={false} tickFormatter={(v) => formatPKR(Number(v))} width={78} />
                <ChartTooltip content={tooltip} />
                <Bar dataKey="income" name={t("dashboard.totalIncome")} fill="var(--color-income)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="expenses" name={t("dashboard.totalExpenses")} fill="var(--color-expenses)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ChartContainer>
            <div className="mt-3 flex flex-wrap justify-center gap-3 text-xs"><LegendItem color="var(--income)" label={t("dashboard.totalIncome")} /><LegendItem color="var(--expense)" label={t("dashboard.totalExpenses")} /></div>
          </ClientOnly> : <EmptyContent icon={BarChart3} text={t("dashboard.noData")} />}
        </ChartCard>
        <ChartCard title={t("dashboard.byCategory")} subtitle={t("dashboard.selectedPeriod")}>
          {categoryData.length ? <ClientOnly fallback={<ChartPlaceholder />}>
            <ChartContainer config={chartConfig} className="mt-4 h-60 w-full" aria-label={t("dashboard.byCategory")}>
              <ExpensePieChart><ChartTooltip content={tooltip} /><Pie data={categoryData} dataKey="amount" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} isAnimationActive={false}>{categoryData.map((c) => <Cell key={c.id} fill={c.fill} />)}</Pie></ExpensePieChart>
            </ChartContainer>
            <ul className="mt-3 space-y-2 text-xs">{categoryData.map((c) => <li key={c.id} className="flex items-center justify-between gap-2"><LegendItem color={c.fill} label={c.name} /><Money value={c.amount} className="shrink-0" /></li>)}</ul>
          </ClientOnly> : <EmptyContent icon={PieChart} text={t("dashboard.noData")} />}
        </ChartCard>
        <ChartCard title={t("dashboard.profitTrend")} subtitle={t("dashboard.lastSixMonths")}>
          {monthly.some((m) => m.income || m.expenses) ? <ClientOnly fallback={<ChartPlaceholder />}>
            <ChartContainer config={chartConfig} className="mt-4 h-60 w-full" dir="ltr" aria-label={t("dashboard.profitTrend")}>
              <ProfitLineChart data={monthly} accessibilityLayer margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} /><XAxis dataKey="month" tickLine={false} axisLine={false} reversed={dir === "rtl"} interval={0} tickMargin={8} />
                <YAxis orientation={dir === "rtl" ? "right" : "left"} tickLine={false} axisLine={false} tickFormatter={(v) => formatPKR(Number(v))} width={78} />
                <ReferenceLine y={0} stroke="var(--border)" /><ChartTooltip content={tooltip} />
                <Line type="monotone" dataKey="profit" name={t("dashboard.netProfit")} stroke="var(--color-profit)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
              </ProfitLineChart>
            </ChartContainer>
          </ClientOnly> : <EmptyContent icon={LineChart} text={t("dashboard.noData")} />}
        </ChartCard>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <DueCard title={t("dashboard.toReceive")} parties={dueCustomers} kind="customer" />
        <DueCard title={t("dashboard.toPay")} parties={dueSuppliers} kind="supplier" />
      </section>

      <section className="rounded-[20px] border border-border bg-card p-5 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{t("dashboard.recent")}</h3>
          <Link to="/transactions" className="text-sm font-medium text-forest hover:underline dark:text-mint">{t("dashboard.viewAll")}</Link>
        </div>
        {recent.length ? <ul className="mt-4 divide-y divide-border">{recent.map((r) => <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
          <div className="min-w-0"><p className="truncate text-sm font-semibold">{r.description}</p><div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{formatDate(r.date, lang)}</span><StatusPill tone="grey">{t(`dashboard.types.${r.type}`)}</StatusPill>{r.status && <StatusPill tone="amber">{t(`dashboard.${r.status}`)}</StatusPill>}</div></div>
          <Money value={r.amount} className={cn("shrink-0 text-sm font-semibold", r.incoming ? "text-income" : "text-expense")} />
        </li>)}</ul> : <div className="flex flex-col items-center py-10 text-center">
          <span className="inline-flex size-14 items-center justify-center rounded-full bg-accent text-forest dark:text-mint"><Receipt className="size-6" /></span>
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">{t("dashboard.noTransactions")}</p>
        </div>}
      </section>
      </>}
    </div>
  );
}

function validDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function topDues(parties: PartySummary[]) {
  return parties.filter((p) => p.balance > 0).sort((a, b) => b.overdue - a.overdue || b.balance - a.balance || a.party.name.localeCompare(b.party.name)).slice(0, 5);
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-[20px] border border-border bg-card p-5 shadow-card"><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>{children}</section>;
}

function ChartPlaceholder() {
  return <div className="mt-4 h-60 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex min-w-0 items-center gap-2"><span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} /><span className="truncate">{label}</span></span>;
}

function EmptyContent({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return <div className="flex flex-col items-center py-8 text-center text-muted-foreground"><Icon className="size-8 opacity-50" /><p className="mt-2 text-sm">{text}</p></div>;
}

function DueCard({ title, parties, kind }: { title: string; parties: PartySummary[]; kind: "customer" | "supplier" }) {
  const { t } = usePrefs();
  return <section className="min-w-0 rounded-[20px] border border-border bg-card p-5 shadow-card">
    <h3 className="font-semibold">{title}</h3>
    {parties.length ? <ul className="mt-3 divide-y divide-border">{parties.map((p) => <li key={p.party.id} className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3">
      <div className="min-w-0"><Link to={kind === "customer" ? "/customers" : "/suppliers"} search={{ id: p.party.id }} className="block truncate text-sm font-semibold hover:text-forest dark:hover:text-mint after:absolute after:inset-0">{p.party.name}</Link><div className="mt-1 flex flex-wrap items-center gap-2">{kind === "customer" && <BadgeChip badge={p.badge} />}{p.overdue > 0 && <StatusPill tone="red">{t("dashboard.overdue")}</StatusPill>}</div></div>
      <Money value={p.balance} className="shrink-0 text-sm font-semibold" />
    </li>)}</ul> : <EmptyContent icon={CheckCircle2} text={t("dashboard.noDues")} />}
  </section>;
}
