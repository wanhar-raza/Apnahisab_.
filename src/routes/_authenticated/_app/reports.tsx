import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { ArrowLeft, CalendarDays, Download, FileText, PieChart as PieChartIcon, Printer, Scale, Users, type LucideIcon } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Btn, Chip, EmptyState, ListSkeleton, LoadError, Money, SummaryStrip } from "@/components/ledger/ui";
import { useCurrentBusiness } from "@/lib/current-business";
import { downloadCSV } from "@/lib/csv";
import { formatDate, periodRange } from "@/lib/dates";
import { formatPKR } from "@/lib/format";
import { daysBetween, periodTotals, round2, todayISO, type LedgerData } from "@/lib/ledger";
import { useLedger, usePartySummaries } from "@/lib/ledger-data";
import { usePrefs } from "@/lib/prefs";
import { cn } from "@/lib/utils";

function validateReportSearch(search: Record<string, unknown>) {
  const text = (key: string, fallback = "") => typeof search[key] === "string" ? search[key] as string : fallback;
  return { type: text("type"), period: text("period", "month"), from: text("from"), to: text("to") };
}

export const Route = createFileRoute("/_authenticated/_app/reports")({
  validateSearch: validateReportSearch,
  head: () => ({ meta: [
    { title: "Reports — ApnaHisab" },
    { name: "description", content: "Profit and loss, expense category and customer receivables aging reports in ApnaHisab." },
    { name: "robots", content: "noindex" },
    { property: "og:title", content: "Reports — ApnaHisab" },
    { property: "og:description", content: "Profit and loss, expense category and customer receivables aging reports in ApnaHisab." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ReportsPage,
});

const REPORT_TYPES = ["pnl", "expenses", "aging"] as const;
const PERIODS = ["today", "week", "month", "year", "custom"] as const;
type ReportType = (typeof REPORT_TYPES)[number];
type CategoryTotal = { id: string; name: string; amount: number };
type AgingRow = { id: string; name: string; notDue: number; days1to30: number; days31to60: number; over60: number; total: number };

function ReportsPage() {
  const { t, lang, dir } = usePrefs();
  const { business } = useCurrentBusiness();
  const ledger = useLedger();
  const customers = usePartySummaries("customer");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const type = REPORT_TYPES.find((value) => value === search.type);
  const period = PERIODS.find((value) => value === search.period) ?? "month";
  const today = todayISO();
  const currentMonth = periodRange("month", today);
  const range = period === "custom"
    ? { from: validDate(search.from) ? search.from : currentMonth.from, to: validDate(search.to) ? search.to : currentMonth.to }
    : periodRange(period, today);
  const invalidRange = range.from > range.to;
  const locale = lang === "ur" ? "ur-PK" : "en-GB";
  const updateSearch = (patch: { type?: string; period?: string; from?: string; to?: string }) => {
    void navigate({ to: ".", search: (previous) => ({ ...previous, ...patch }) });
  };

  const categoryTotals = useMemo(() => ({
    income: groupByCategory(ledger.data.incomes, range.from, range.to, ledger.categories, t("reports.uncategorized")),
    expenses: groupByCategory(ledger.data.expenses, range.from, range.to, ledger.categories, t("reports.uncategorized")),
  }), [ledger.data.incomes, ledger.data.expenses, ledger.categories, range.from, range.to, t]);
  const totals = periodTotals(ledger.data, range.from, range.to);
  const pnlChart = useMemo(
    () => profitChartData(ledger.data, range.from, range.to, locale),
    [ledger.data, range.from, range.to, locale],
  );
  const aging = useMemo(() => {
    const rows: AgingRow[] = customers.summaries.filter((summary) => summary.balance > 0).map((summary) => {
      const row: AgingRow = { id: summary.party.id, name: summary.party.name, notDue: 0, days1to30: 0, days31to60: 0, over60: 0, total: 0 };
      for (const debt of summary.states) {
        if (debt.remaining <= 0) continue;
        const overdue = daysBetween(debt.due, today);
        const key = overdue <= 0 ? "notDue" : overdue <= 30 ? "days1to30" : overdue <= 60 ? "days31to60" : "over60";
        row[key] = round2(row[key] + debt.remaining);
        row.total = round2(row.total + debt.remaining);
      }
      return row;
    }).filter((row) => row.total > 0).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    return {
      rows,
      totals: rows.reduce((all, row) => ({
        notDue: round2(all.notDue + row.notDue),
        days1to30: round2(all.days1to30 + row.days1to30),
        days31to60: round2(all.days31to60 + row.days31to60),
        over60: round2(all.over60 + row.over60),
        total: round2(all.total + row.total),
      }), { notDue: 0, days1to30: 0, days31to60: 0, over60: 0, total: 0 }),
    };
  }, [customers.summaries, today]);

  if (ledger.isError || customers.isError) return <LoadError onRetry={ledger.refetch} />;
  if (ledger.isLoading || customers.isLoading) return <ListSkeleton rows={8} />;

  if (!type) {
    const cards: { type: ReportType; icon: LucideIcon; title: string; text: string }[] = [
      { type: "pnl", icon: Scale, title: t("reports.pnl.title"), text: t("reports.pnl.description") },
      { type: "expenses", icon: PieChartIcon, title: t("reports.expenses.title"), text: t("reports.expenses.description") },
      { type: "aging", icon: Users, title: t("reports.aging.title"), text: t("reports.aging.description") },
    ];
    return (
      <div className="animate-fade-up space-y-6">
        <div><h2 className="text-2xl font-semibold text-forest dark:text-foreground">{t("reports.title")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("reports.subtitle")}</p></div>
        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((card) => <button key={card.type} type="button" onClick={() => updateSearch({ type: card.type })} className="group rounded-[20px] border border-border bg-card p-6 text-start shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald/50 hover:shadow-soft">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-accent text-forest dark:text-mint"><card.icon className="size-6" /></span>
            <h3 className="mt-5 text-lg font-semibold">{card.title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{card.text}</p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-forest dark:text-mint">{t("reports.open")}<ArrowLeft className="size-4 rotate-180 rtl:rotate-0" /></span>
          </button>)}
        </div>
      </div>
    );
  }

  const title = t(`reports.${type}.title`);
  const periodLabel = type === "aging" ? t("reports.asOf", { date: formatDate(today, lang) }) : `${formatDate(range.from, lang)} – ${formatDate(range.to, lang)}`;
  const hasData = type === "pnl" ? totals.income !== 0 || totals.expenses !== 0 : type === "expenses" ? categoryTotals.expenses.length > 0 : aging.rows.length > 0;
  const expenseTotal = totals.expenses;
  const largestExpense = categoryTotals.expenses[0];
  const overdueTotal = round2(aging.totals.days1to30 + aging.totals.days31to60 + aging.totals.over60);
  const chartConfig = {
    income: { label: t("reports.income"), color: "var(--income)" },
    expenses: { label: t("reports.expense"), color: "var(--expense)" },
    amount: { label: t("reports.amount"), color: "var(--chart-1)" },
  };
  const tooltip = <ChartTooltipContent dir={dir} formatter={(value, name, item) => <div className="flex w-full items-center justify-between gap-3"><span>{item.payload?.name ?? String(name)}</span><Money value={Number(value)} className="font-semibold" /></div>} />;

  const exportReport = () => {
    const heading = [[business.name], [title], [periodLabel], []];
    if (type === "pnl") {
      downloadCSV(`profit-loss-${range.from}-${range.to}.csv`, [
        ...heading,
        [t("reports.section"), t("reports.category"), t("reports.amount")],
        ...categoryTotals.income.map((row) => [t("reports.income"), row.name, formatPKR(row.amount)]),
        [t("reports.income"), t("reports.subtotal"), formatPKR(totals.income)],
        ...categoryTotals.expenses.map((row) => [t("reports.expense"), row.name, formatPKR(row.amount)]),
        [t("reports.expense"), t("reports.subtotal"), formatPKR(totals.expenses)],
        [t("reports.netResult"), "", formatPKR(totals.profit)],
      ]);
    } else if (type === "expenses") {
      downloadCSV(`expenses-by-category-${range.from}-${range.to}.csv`, [
        ...heading,
        [t("reports.category"), t("reports.amount"), t("reports.share")],
        ...categoryTotals.expenses.map((row) => [row.name, formatPKR(row.amount), `${expenseTotal ? round2(row.amount / expenseTotal * 100) : 0}%`]),
        [t("reports.total"), formatPKR(expenseTotal), "100%"],
      ]);
    } else {
      downloadCSV(`customer-receivables-aging-${today}.csv`, [
        ...heading,
        [t("reports.customer"), t("reports.buckets.notDue"), t("reports.buckets.days1to30"), t("reports.buckets.days31to60"), t("reports.buckets.over60"), t("reports.total")],
        ...aging.rows.map((row) => [row.name, formatPKR(row.notDue), formatPKR(row.days1to30), formatPKR(row.days31to60), formatPKR(row.over60), formatPKR(row.total)]),
        [t("reports.total"), formatPKR(aging.totals.notDue), formatPKR(aging.totals.days1to30), formatPKR(aging.totals.days31to60), formatPKR(aging.totals.over60), formatPKR(aging.totals.total)],
      ]);
    }
  };

  return (
    <div className="print-report animate-fade-up space-y-5">
      <Btn onClick={() => updateSearch({ type: "" })} variant="ghost" className="print:hidden -ms-3"><ArrowLeft className="size-4 rtl:rotate-180" />{t("reports.back")}</Btn>
      <header className="border-b border-border pb-4 print:border-black print:pb-4">
        <p className="text-sm font-medium text-muted-foreground">{business.name}</p>
        <h2 className="mt-1 text-2xl font-semibold text-forest dark:text-foreground">{title}</h2>
        <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><CalendarDays className="size-4 print:hidden" />{periodLabel}</p>
      </header>

      {type !== "aging" && <div className="space-y-3 print:hidden">
        <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={t("reports.period")}>
          {PERIODS.map((value) => <Chip key={value} active={period === value} onClick={() => updateSearch({ period: value })}>{t(`reports.periods.${value}`)}</Chip>)}
        </div>
        {period === "custom" && <div className="grid max-w-lg gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-sm text-muted-foreground">{t("reports.from")}<input type="date" value={range.from} max={range.to} onChange={(event) => updateSearch({ from: event.target.value })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-foreground" /></label>
          <label className="min-w-0 text-sm text-muted-foreground">{t("reports.to")}<input type="date" value={range.to} min={range.from} onChange={(event) => updateSearch({ to: event.target.value })} className="mt-1 h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-foreground" /></label>
        </div>}
      </div>}

      <div className="flex flex-wrap gap-2 print:hidden">
        <Btn onClick={exportReport} disabled={!hasData || invalidRange}><Download className="size-4" />{t("reports.export")}</Btn>
        <Btn onClick={() => window.print()} disabled={!hasData || invalidRange}><Printer className="size-4" />{t("reports.print")}</Btn>
      </div>

      {invalidRange && type !== "aging" ? <p role="alert" className="rounded-xl border border-destructive/30 bg-card p-4 text-destructive">{t("reports.invalidRange")}</p> : <>
        {type === "pnl" && <SummaryStrip items={[
          { label: t("reports.income"), value: <Money value={totals.income} />, tone: "text-income" },
          { label: t("reports.expense"), value: <Money value={totals.expenses} />, tone: "text-expense" },
          { label: t(totals.profit < 0 ? "reports.netLoss" : "reports.netProfit"), value: <Money value={Math.abs(totals.profit)} />, tone: totals.profit < 0 ? "text-expense" : "text-income" },
        ]} />}
        {type === "expenses" && <SummaryStrip items={[
          { label: t("reports.totalExpenses"), value: <Money value={expenseTotal} />, tone: "text-expense" },
          { label: t("reports.categories"), value: new Intl.NumberFormat(locale).format(categoryTotals.expenses.length) },
          { label: t("reports.largestCategory"), value: largestExpense ? <Money value={largestExpense.amount} /> : "—" },
        ]} />}
        {type === "aging" && <SummaryStrip items={[
          { label: t("reports.totalReceivable"), value: <Money value={aging.totals.total} /> },
          { label: t("reports.buckets.notDue"), value: <Money value={aging.totals.notDue} />, tone: "text-income" },
          { label: t("reports.totalOverdue"), value: <Money value={overdueTotal} />, tone: overdueTotal > 0 ? "text-expense" : "text-foreground" },
        ]} />}

        {!hasData ? <EmptyState icon={FileText} title={t("reports.emptyTitle")} text={t("reports.emptyText")} /> : <>
          <section className="min-w-0 rounded-[20px] border border-border bg-card p-5 shadow-card print:break-inside-avoid">
            <h3 className="font-semibold">{type === "pnl" ? t("reports.incomeVsExpenses") : type === "expenses" ? t("reports.expenses.title") : t("reports.aging.title")}</h3>
            <ClientOnly fallback={<div className="mt-4 h-64 animate-pulse rounded-xl bg-muted" aria-busy="true" />}>
              {type === "pnl" && <ChartContainer config={chartConfig} className="mt-4 h-64 w-full" dir="ltr" aria-label={t("reports.incomeVsExpenses")}>
                <BarChart data={pnlChart} accessibilityLayer margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} reversed={dir === "rtl"} tickMargin={8} />
                  <YAxis orientation={dir === "rtl" ? "right" : "left"} tickLine={false} axisLine={false} tickFormatter={(value) => formatPKR(Number(value))} width={78} />
                  <ChartTooltip content={tooltip} /><Bar dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} isAnimationActive={false} /><Bar dataKey="expenses" fill="var(--color-expenses)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ChartContainer>}
              {type === "expenses" && <ChartContainer config={chartConfig} className="mt-4 h-64 w-full" aria-label={t("reports.expenses.title")}>
                <PieChart><ChartTooltip content={tooltip} /><Pie data={categoryTotals.expenses} dataKey="amount" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} isAnimationActive={false}>{categoryTotals.expenses.map((row, index) => <Cell key={row.id} fill={`var(--chart-${index % 5 + 1})`} />)}</Pie></PieChart>
              </ChartContainer>}
              {type === "aging" && <ChartContainer config={chartConfig} className="mt-4 h-64 w-full" dir="ltr" aria-label={t("reports.aging.title")}>
                <BarChart data={agingChart(aging.totals, t)} accessibilityLayer margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                  <CartesianGrid vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} reversed={dir === "rtl"} interval={0} tickMargin={8} tick={{ fontSize: 11 }} />
                  <YAxis orientation={dir === "rtl" ? "right" : "left"} tickLine={false} axisLine={false} tickFormatter={(value) => formatPKR(Number(value))} width={78} />
                  <ChartTooltip content={tooltip} /><Bar dataKey="amount" radius={[4, 4, 0, 0]} isAnimationActive={false}>{["var(--chart-1)", "var(--chart-3)", "var(--chart-5)", "var(--chart-2)"].map((fill, index) => <Cell key={fill} fill={fill} />)}</Bar>
                </BarChart>
              </ChartContainer>}
            </ClientOnly>
            {type === "pnl" && <div className="mt-3 flex justify-center gap-5 text-xs"><Legend color="var(--income)" label={t("reports.income")} /><Legend color="var(--expense)" label={t("reports.expense")} /></div>}
          </section>

          <section className="min-w-0 overflow-hidden rounded-[20px] border border-border bg-card shadow-card print:break-inside-auto">
            <div className="overflow-x-auto print:overflow-visible">
              {type === "pnl" ? <ProfitLossTable incomeRows={categoryTotals.income} expenseRows={categoryTotals.expenses} income={totals.income} expenses={totals.expenses} profit={totals.profit} />
                : type === "expenses" ? <ExpenseTable rows={categoryTotals.expenses} total={expenseTotal} locale={locale} />
                : <AgingTable rows={aging.rows} totals={aging.totals} />}
            </div>
          </section>
          {type === "pnl" && <p className="text-sm text-muted-foreground">{t("reports.profitNote")}</p>}
        </>}
      </>}
    </div>
  );
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function groupByCategory(entries: { amount: number; entry_date: string; category_id: string | null }[], from: string, to: string, categories: { id: string; name: string }[], uncategorized: string): CategoryTotal[] {
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const groups = new Map<string, number>();
  for (const entry of entries) {
    if (entry.entry_date < from || entry.entry_date > to) continue;
    const id = entry.category_id ?? "uncategorized";
    groups.set(id, (groups.get(id) ?? 0) + Math.round(entry.amount * 100));
  }
  return [...groups].map(([id, cents]) => ({ id, name: id === "uncategorized" ? uncategorized : names.get(id) ?? uncategorized, amount: cents / 100 })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

function profitChartData(data: LedgerData, from: string, to: string, locale: string) {
  const byDay = daysBetween(from, to) + 1 <= 31;
  const groups = new Map<string, { income: number; expenses: number }>();
  const add = (date: string, key: "income" | "expenses", amount: number) => {
    if (date < from || date > to) return;
    const group = byDay ? date : date.slice(0, 7);
    const row = groups.get(group) ?? { income: 0, expenses: 0 };
    row[key] = round2(row[key] + amount);
    groups.set(group, row);
  };
  data.incomes.forEach((entry) => add(entry.entry_date, "income", entry.amount));
  data.expenses.forEach((entry) => add(entry.entry_date, "expenses", entry.amount));
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, values]) => ({
    ...values,
    name: new Intl.DateTimeFormat(locale, byDay ? { day: "numeric", month: "short", timeZone: "UTC" } : { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${byDay ? key : `${key}-01`}T00:00:00Z`)),
  }));
}

function agingChart(totals: { notDue: number; days1to30: number; days31to60: number; over60: number }, t: (key: string) => string) {
  return [
    { name: t("reports.buckets.notDue"), amount: totals.notDue },
    { name: t("reports.buckets.days1to30"), amount: totals.days1to30 },
    { name: t("reports.buckets.days31to60"), amount: totals.days31to60 },
    { name: t("reports.buckets.over60"), amount: totals.over60 },
  ];
}

function TableShell({ children, minWidth = "min-w-[560px]" }: { children: ReactNode; minWidth?: string }) {
  return <table className={cn("w-full border-collapse text-start text-sm print:text-[10px]", minWidth)}>{children}</table>;
}
const headCell = "bg-muted/60 px-4 py-3 text-start text-xs font-semibold text-muted-foreground";
const bodyCell = "border-t border-border px-4 py-3 text-start align-middle";

function ProfitLossTable({ incomeRows, expenseRows, income, expenses, profit }: { incomeRows: CategoryTotal[]; expenseRows: CategoryTotal[]; income: number; expenses: number; profit: number }) {
  const { t } = usePrefs();
  return <TableShell>
    <thead><tr><th className={headCell}>{t("reports.section")}</th><th className={headCell}>{t("reports.category")}</th><th className={cn(headCell, "text-end")}>{t("reports.amount")}</th></tr></thead>
    <tbody>
      <CategoryRows label={t("reports.income")} rows={incomeRows} />
      <tr className="bg-muted/40 font-semibold"><td className={bodyCell}>{t("reports.income")}</td><td className={bodyCell}>{t("reports.subtotal")}</td><td className={cn(bodyCell, "text-end")}><Money value={income} /></td></tr>
      <CategoryRows label={t("reports.expense")} rows={expenseRows} />
      <tr className="bg-muted/40 font-semibold"><td className={bodyCell}>{t("reports.expense")}</td><td className={bodyCell}>{t("reports.subtotal")}</td><td className={cn(bodyCell, "text-end")}><Money value={expenses} /></td></tr>
    </tbody>
    <tfoot><tr className={cn("border-t-2 border-foreground/30 font-bold", profit < 0 ? "text-expense" : "text-income")}><td className={bodyCell} colSpan={2}>{t(profit < 0 ? "reports.netLoss" : "reports.netProfit")}</td><td className={cn(bodyCell, "text-end")}><Money value={Math.abs(profit)} /></td></tr></tfoot>
  </TableShell>;
}

function CategoryRows({ label, rows }: { label: string; rows: CategoryTotal[] }) {
  return <>{rows.map((row) => <tr key={`${label}-${row.id}`}><td className={bodyCell}>{label}</td><td className={bodyCell}>{row.name}</td><td className={cn(bodyCell, "text-end")}><Money value={row.amount} /></td></tr>)}</>;
}

function ExpenseTable({ rows, total, locale }: { rows: CategoryTotal[]; total: number; locale: string }) {
  const { t } = usePrefs();
  const percent = (value: number) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(total ? value / total : 0);
  return <TableShell>
    <thead><tr><th className={headCell}>{t("reports.category")}</th><th className={cn(headCell, "text-end")}>{t("reports.amount")}</th><th className={cn(headCell, "text-end")}>{t("reports.share")}</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}><td className={bodyCell}>{row.name}</td><td className={cn(bodyCell, "text-end")}><Money value={row.amount} /></td><td className={cn(bodyCell, "text-end")}><bdi>{percent(row.amount)}</bdi></td></tr>)}</tbody>
    <tfoot><tr className="border-t-2 border-foreground/30 font-bold"><td className={bodyCell}>{t("reports.total")}</td><td className={cn(bodyCell, "text-end")}><Money value={total} /></td><td className={cn(bodyCell, "text-end")}><bdi>{percent(total)}</bdi></td></tr></tfoot>
  </TableShell>;
}

function AgingTable({ rows, totals }: { rows: AgingRow[]; totals: Omit<AgingRow, "id" | "name"> }) {
  const { t } = usePrefs();
  const cells = (row: Omit<AgingRow, "id" | "name">) => <>{([row.notDue, row.days1to30, row.days31to60, row.over60, row.total]).map((amount, index) => <td key={index} className={cn(bodyCell, "text-end", index === 4 && "font-semibold")}><Money value={amount} /></td>)}</>;
  return <TableShell minWidth="min-w-[760px]">
    <thead><tr><th className={headCell}>{t("reports.customer")}</th>{(["notDue", "days1to30", "days31to60", "over60"] as const).map((key) => <th key={key} className={cn(headCell, "text-end")}>{t(`reports.buckets.${key}`)}</th>)}<th className={cn(headCell, "text-end")}>{t("reports.total")}</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={row.id}><td className={cn(bodyCell, "font-medium")}>{row.name}</td>{cells(row)}</tr>)}</tbody>
    <tfoot><tr className="border-t-2 border-foreground/30 font-bold"><td className={bodyCell}>{t("reports.total")}</td>{cells(totals)}</tr></tfoot>
  </TableShell>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-2"><span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: color }} /><span>{label}</span></span>;
}
