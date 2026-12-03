// Pure hisab rules. No network, no React: every balance in the app comes from these functions.
export type Income = { id: string; amount: number; entry_date: string; category_id: string | null; customer_id: string | null; description: string | null; status: "received" | "pending"; due_date: string | null; created_at: string };
export type Expense = { id: string; amount: number; entry_date: string; category_id: string | null; supplier_id: string | null; description: string | null; status: "paid" | "unpaid"; due_date: string | null; receipt_url: string | null; created_at: string };
export type Payment = { id: string; party_id: string; amount: number; payment_date: string; note: string | null; created_at: string };
export type Adjustment = { id: string; amount: number; adjustment_date: string; reason: string; created_at: string };
export type Party = { id: string; name: string; phone: string | null; address: string | null; notes: string | null; opening_balance: number; created_at: string };
export type Category = { id: string; kind: "income" | "expense"; name: string; is_default: boolean; archived: boolean };
export type LedgerData = { incomes: Income[]; expenses: Expense[]; customerPayments: Payment[]; supplierPayments: Payment[]; adjustments: Adjustment[] };

export const DEFAULT_DUE_DAYS = 30;
const cents = (n: number) => Math.round(n * 100);
export const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (list: { amount: number }[]) => list.reduce((s, x) => s + cents(x.amount), 0) / 100;

export function todayISO(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
const toUTC = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export function addDays(iso: string, days: number): string {
  return new Date(toUTC(iso) + days * 86400000).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / 86400000);
}
const byDate = <T extends { date: string; created_at: string }>(a: T, b: T) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at);

// ---------- Cash ----------
export type CashSource = "opening" | "income" | "customer_payment" | "expense" | "supplier_payment" | "adjustment";
export type CashMove = { id: string; source: CashSource; date: string; created_at: string; description: string | null; partyId: string | null; amount: number; balance: number };

/** Cash = opening + cash income + customer payments - paid expenses - supplier payments ± adjustments. */
export function cashMovements(opening: number, openedAt: string, d: LedgerData): CashMove[] {
  const moves: Omit<CashMove, "balance">[] = [
    ...d.incomes.filter((i) => i.status === "received").map((i) => ({ id: i.id, source: "income" as const, date: i.entry_date, created_at: i.created_at, description: i.description, partyId: i.customer_id, amount: i.amount })),
    ...d.customerPayments.map((p) => ({ id: p.id, source: "customer_payment" as const, date: p.payment_date, created_at: p.created_at, description: p.note, partyId: p.party_id, amount: p.amount })),
    ...d.expenses.filter((e) => e.status === "paid").map((e) => ({ id: e.id, source: "expense" as const, date: e.entry_date, created_at: e.created_at, description: e.description, partyId: e.supplier_id, amount: -e.amount })),
    ...d.supplierPayments.map((p) => ({ id: p.id, source: "supplier_payment" as const, date: p.payment_date, created_at: p.created_at, description: p.note, partyId: p.party_id, amount: -p.amount })),
    ...d.adjustments.map((a) => ({ id: a.id, source: "adjustment" as const, date: a.adjustment_date, created_at: a.created_at, description: a.reason, partyId: null, amount: a.amount })),
  ].sort(byDate);
  let running = cents(opening);
  const out: CashMove[] = [{ id: "opening", source: "opening", date: openedAt.slice(0, 10), created_at: openedAt, description: null, partyId: null, amount: opening, balance: opening }];
  for (const m of moves) {
    running += cents(m.amount);
    out.push({ ...m, balance: running / 100 });
  }
  return out;
}
export function cashBalance(opening: number, d: LedgerData): number {
  return cashMovements(opening, "1970-01-01", d).at(-1)?.balance ?? opening;
}

// ---------- Profit and loss ----------
/** Profit = income recorded - expenses recorded, whether or not the money has moved. Dates are inclusive. */
export function periodTotals(d: LedgerData, from: string | null, to: string | null) {
  const inRange = (date: string) => (!from || date >= from) && (!to || date <= to);
  const inc = d.incomes.filter((i) => inRange(i.entry_date));
  const exp = d.expenses.filter((e) => inRange(e.entry_date));
  const income = sum(inc);
  const expenses = sum(exp);
  return {
    income,
    expenses,
    profit: round2(income - expenses),
    pendingIncome: sum(inc.filter((i) => i.status === "pending")),
    unpaidExpenses: sum(exp.filter((e) => e.status === "unpaid")),
  };
}

// ---------- Udhar: customers and suppliers share the same maths ----------
export type DebtEntry = { id: string; amount: number; entry_date: string; due_date: string | null; description: string | null; created_at: string };
export type Debt = { id: string; date: string; created_at: string; due: string; amount: number; description: string | null; opening: boolean };
export type DebtState = Debt & { remaining: number; finishedOn: string | null };

/** A party's debts: the opening balance (dated when the party was added) plus each udhar entry. Due date defaults to 30 days after. */
export function partyDebts(party: Party, entries: DebtEntry[]): Debt[] {
  const debts: Debt[] = entries.map((e) => ({ id: e.id, date: e.entry_date, created_at: e.created_at, due: e.due_date ?? addDays(e.entry_date, DEFAULT_DUE_DAYS), amount: e.amount, description: e.description, opening: false }));
  if (party.opening_balance > 0) {
    const date = party.created_at.slice(0, 10);
    debts.push({ id: "opening", date, created_at: "", due: addDays(date, DEFAULT_DUE_DAYS), amount: party.opening_balance, description: null, opening: true });
  }
  return debts.sort(byDate);
}

/** Each payment goes to the oldest open debt first (FIFO). */
export function allocateFIFO(debts: Debt[], payments: Payment[]): DebtState[] {
  const states = debts.map((d) => ({ ...d, left: cents(d.amount), finishedOn: null as string | null }));
  const pays = payments.map((p) => ({ date: p.payment_date, created_at: p.created_at, left: cents(p.amount) })).sort(byDate);
  let i = 0;
  for (const p of pays) {
    while (p.left > 0 && i < states.length) {
      const s = states[i]!;
      const used = Math.min(s.left, p.left);
      s.left -= used;
      p.left -= used;
      if (s.left === 0) {
        s.finishedOn = p.date;
        i++;
      }
    }
  }
  return states.map(({ left, ...s }) => ({ ...s, remaining: left / 100 }));
}

export type BadgeKind = "does_not_pay" | "late" | "on_time" | "new";
export type BadgeInfo = { kind: BadgeKind; finished: number; late: number; overdueDays: number };

/** Does not pay: any open udhar more than 60 days past due (overrides). New: under 2 finished. Late: more than half finished late. Else on time. */
export function computeBadge(states: DebtState[], today: string): BadgeInfo {
  const done = states.filter((s) => s.finishedOn !== null);
  const late = done.filter((s) => s.finishedOn! > s.due).length;
  const overdueDays = Math.max(0, ...states.filter((s) => s.remaining > 0).map((s) => daysBetween(s.due, today)));
  const kind: BadgeKind = overdueDays > 60 ? "does_not_pay" : done.length < 2 ? "new" : late * 2 > done.length ? "late" : "on_time";
  return { kind, finished: done.length, late, overdueDays };
}

export type PartySummary = { party: Party; balance: number; overdue: number; lastActivity: string | null; badge: BadgeInfo; states: DebtState[] };

/** Balance = opening + udhar entries - payments. Overdue = what is still open on debts whose due date has passed. */
export function summarizeParty(party: Party, entries: DebtEntry[], payments: Payment[], today: string): PartySummary {
  const states = allocateFIFO(partyDebts(party, entries), payments);
  const balance = round2(party.opening_balance + sum(entries) - sum(payments));
  const overdue = states.filter((s) => s.due < today).reduce((t, s) => t + cents(s.remaining), 0) / 100;
  const dates = [...entries.map((e) => e.entry_date), ...payments.map((p) => p.payment_date)].sort();
  return { party, balance, overdue, lastActivity: dates.at(-1) ?? null, badge: computeBadge(states, today), states };
}

export type LedgerRow = { id: string; kind: "opening" | "debt" | "payment"; date: string; created_at: string; description: string | null; debit: number; credit: number; balance: number };

/** Oldest first, with the running balance after each line. */
export function partyLedger(party: Party, entries: DebtEntry[], payments: Payment[]): LedgerRow[] {
  const rows: Omit<LedgerRow, "balance">[] = [
    ...partyDebts(party, entries).map((d) => ({ id: d.id, kind: d.opening ? ("opening" as const) : ("debt" as const), date: d.date, created_at: d.created_at, description: d.description, debit: d.amount, credit: 0 })),
    ...payments.map((p) => ({ id: p.id, kind: "payment" as const, date: p.payment_date, created_at: p.created_at, description: p.note, debit: 0, credit: p.amount })),
  ].sort(byDate);
  let running = 0;
  return rows.map((r) => {
    running += cents(r.debit) - cents(r.credit);
    return { ...r, balance: running / 100 };
  });
}

export const customerEntries = (d: LedgerData, id: string): DebtEntry[] => d.incomes.filter((i) => i.customer_id === id && i.status === "pending");
export const supplierEntries = (d: LedgerData, id: string): DebtEntry[] => d.expenses.filter((e) => e.supplier_id === id && e.status === "unpaid");
