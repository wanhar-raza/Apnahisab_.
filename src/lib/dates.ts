import type { Lang } from "./prefs";

/** "12 Jan 2026" from a YYYY-MM-DD date, in the reader's language. */
export function formatDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return "—";
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return new Intl.DateTimeFormat(lang === "ur" ? "ur-PK" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(d);
}

export type PeriodKey = "today" | "week" | "month" | "year";
/** First and last day (inclusive) of the period that contains `today`. Weeks start on Monday. */
export function periodRange(key: PeriodKey, today: string): { from: string; to: string } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (key === "today") return { from: today, to: today };
  if (key === "month") return { from: `${today.slice(0, 7)}-01`, to: iso(new Date(Date.UTC(y, m, 0))) };
  if (key === "year") return { from: `${y}-01-01`, to: `${y}-12-31` };
  const d = new Date(Date.UTC(y, m - 1, Number(today.slice(8, 10))));
  const back = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - back * 86400000);
  return { from: iso(start), to: iso(new Date(start.getTime() + 6 * 86400000)) };
}
