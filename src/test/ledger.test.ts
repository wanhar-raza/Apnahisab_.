import { describe, expect, it } from "vitest";
import { allocateFIFO, cashBalance, computeBadge, partyDebts, partyLedger, periodTotals, summarizeParty, type Expense, type Income, type LedgerData, type Party, type Payment } from "@/lib/ledger";

const empty: LedgerData = { incomes: [], expenses: [], customerPayments: [], supplierPayments: [], adjustments: [] };
const inc = (o: Partial<Income>): Income => ({ id: "i", amount: 1000, entry_date: "2026-01-10", category_id: null, customer_id: null, description: null, status: "received", due_date: null, created_at: "2026-01-10T10:00:00Z", ...o });
const exp = (o: Partial<Expense>): Expense => ({ id: "e", amount: 400, entry_date: "2026-01-10", category_id: null, supplier_id: null, description: null, status: "paid", due_date: null, receipt_url: null, created_at: "2026-01-10T10:00:00Z", ...o });
const pay = (o: Partial<Payment>): Payment => ({ id: "p", party_id: "c1", amount: 500, payment_date: "2026-01-20", note: null, created_at: "2026-01-20T10:00:00Z", ...o });
const ahmed: Party = { id: "c1", name: "Ahmed", phone: null, address: null, notes: null, opening_balance: 0, created_at: "2026-01-01T00:00:00Z" };
const udhar = (id: string, date: string, amount = 1000, due: string | null = null) => inc({ id, entry_date: date, created_at: `${date}T10:00:00Z`, amount, status: "pending", customer_id: "c1", due_date: due });

describe("accounting rules", () => {
  it("cash sale: income up, cash up", () => {
    const d = { ...empty, incomes: [inc({})] };
    expect(periodTotals(d, null, null).income).toBe(1000);
    expect(cashBalance(5000, d)).toBe(6000);
  });
  it("udhar sale: income up, receivable up, cash unchanged", () => {
    const d = { ...empty, incomes: [udhar("u1", "2026-01-10")] };
    expect(periodTotals(d, null, null).income).toBe(1000);
    expect(cashBalance(5000, d)).toBe(5000);
    expect(summarizeParty(ahmed, d.incomes, [], "2026-01-11").balance).toBe(1000);
  });
  it("customer payment: cash up, receivable down, not income again", () => {
    const d = { ...empty, incomes: [udhar("u1", "2026-01-10")], customerPayments: [pay({ amount: 600 })] };
    expect(cashBalance(5000, d)).toBe(5600);
    expect(summarizeParty(ahmed, d.incomes, d.customerPayments, "2026-01-21").balance).toBe(400);
    expect(periodTotals(d, null, null).income).toBe(1000);
  });
  it("paid expense: expense up, cash down", () => {
    const d = { ...empty, expenses: [exp({})] };
    expect(periodTotals(d, null, null).expenses).toBe(400);
    expect(cashBalance(5000, d)).toBe(4600);
  });
  it("unpaid bill: expense up, payable up, cash unchanged", () => {
    const d = { ...empty, expenses: [exp({ status: "unpaid", supplier_id: "s1" })] };
    expect(periodTotals(d, null, null).expenses).toBe(400);
    expect(cashBalance(5000, d)).toBe(5000);
    expect(summarizeParty({ ...ahmed, id: "s1" }, d.expenses, [], "2026-01-11").balance).toBe(400);
  });
  it("supplier payment: cash down, payable down, not an expense again", () => {
    const d = { ...empty, expenses: [exp({ status: "unpaid", supplier_id: "s1" })], supplierPayments: [pay({ party_id: "s1", amount: 150 })] };
    expect(cashBalance(5000, d)).toBe(4850);
    expect(summarizeParty({ ...ahmed, id: "s1" }, d.expenses, d.supplierPayments, "2026-01-21").balance).toBe(250);
    expect(periodTotals(d, null, null).expenses).toBe(400);
  });
  it("adjustment changes cash only", () => {
    const d = { ...empty, adjustments: [{ id: "a", amount: -250.5, adjustment_date: "2026-01-12", reason: "Counted less", created_at: "2026-01-12T10:00:00Z" }] };
    expect(cashBalance(5000, d)).toBe(4749.5);
    expect(periodTotals(d, null, null).profit).toBe(0);
  });
  it("profit = income - expenses inside the period only", () => {
    const d = { ...empty, incomes: [inc({}), inc({ id: "i2", entry_date: "2026-02-01" })], expenses: [exp({})] };
    expect(periodTotals(d, "2026-01-01", "2026-01-31").profit).toBe(600);
  });
  it("receivable = opening udhar + pending income - payments, with a running ledger", () => {
    const c = { ...ahmed, opening_balance: 2000 };
    const entries = [udhar("u1", "2026-01-10")];
    const pays = [pay({ amount: 2500 })];
    expect(summarizeParty(c, entries, pays, "2026-01-21").balance).toBe(500);
    expect(partyLedger(c, entries, pays).map((r) => r.balance)).toEqual([2000, 3000, 500]);
  });
});

describe("customer badges", () => {
  it("pays the oldest udhar first and defaults the due date to 30 days", () => {
    const states = allocateFIFO(partyDebts(ahmed, [udhar("u2", "2026-02-01"), udhar("u1", "2026-01-01")]), [pay({ amount: 1500, payment_date: "2026-02-05" })]);
    expect(states.map((s) => [s.id, s.remaining, s.due])).toEqual([["u1", 0, "2026-01-31"], ["u2", 500, "2026-03-03"]]);
  });
  it("New: fewer than 2 finished udhar", () => {
    const s = summarizeParty(ahmed, [udhar("u1", "2026-01-01")], [pay({ amount: 1000, payment_date: "2026-01-05" })], "2026-01-06");
    expect(s.badge.kind).toBe("new");
  });
  it("On time: at least half finished on or before the due date", () => {
    const entries = [udhar("u1", "2026-01-01"), udhar("u2", "2026-01-02")];
    const pays = [pay({ id: "p1", amount: 1000, payment_date: "2026-01-31" }), pay({ id: "p2", amount: 1000, payment_date: "2026-03-01" })];
    expect(summarizeParty(ahmed, entries, pays, "2026-03-02").badge.kind).toBe("on_time");
  });
  it("Late: more than half finished after the due date", () => {
    const entries = [udhar("u1", "2026-01-01"), udhar("u2", "2026-01-02"), udhar("u3", "2026-01-03")];
    const pays = [pay({ id: "p1", amount: 1000, payment_date: "2026-01-10" }), pay({ id: "p2", amount: 2000, payment_date: "2026-03-01" })];
    const b = summarizeParty(ahmed, entries, pays, "2026-03-02").badge;
    expect([b.kind, b.late, b.finished]).toEqual(["late", 2, 3]);
  });
  it("Does not pay: any udhar open more than 60 days past due, overriding the rest", () => {
    const entries = [udhar("u1", "2026-01-01"), udhar("u2", "2026-01-02"), udhar("u3", "2026-01-03", 1000, "2026-01-10")];
    const pays = [pay({ amount: 2000, payment_date: "2026-01-05" })];
    expect(computeBadge(allocateFIFO(partyDebts(ahmed, entries), pays), "2026-03-11").kind).toBe("on_time");
    expect(computeBadge(allocateFIFO(partyDebts(ahmed, entries), pays), "2026-03-12").kind).toBe("does_not_pay");
  });
  it("overdue amount counts only what is still open past its due date", () => {
    const s = summarizeParty(ahmed, [udhar("u1", "2026-01-01"), udhar("u2", "2026-03-01")], [pay({ amount: 300, payment_date: "2026-01-05" })], "2026-03-05");
    expect(s.overdue).toBe(700);
  });
});
