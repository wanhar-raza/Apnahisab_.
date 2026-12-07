import {
  extractEntries as extractEntriesRPC,
  transcribeAudio as transcribeAudioRPC,
} from "./notebook.functions";

export const NOTEBOOK_TYPES = ["udhar_diya", "paisa_mila", "sale", "kharcha"] as const;
export type NotebookType = (typeof NOTEBOOK_TYPES)[number];
export type NotebookField = "customer_name" | "amount" | "type" | "date" | "due_date" | "note";

export type NotebookAIEntry = {
  customer_name: string | null;
  amount: number | null;
  type: NotebookType;
  date: string;
  due_date: string | null;
  note: string;
  uncertain_fields: NotebookField[];
};

export type NotebookDraft = {
  id: string;
  customer_name: string;
  customer_id: string | null;
  amount: string;
  type: NotebookType;
  date: string;
  due_date: string;
  note: string;
  uncertain_fields: NotebookField[];
};

/** Client-safe RPC wrappers: server inference and credentials stay behind src/server. */
export async function transcribeNotebookAudio(base64: string, mimeType: string): Promise<string> {
  return transcribeAudioRPC({ data: { base64, mimeType } });
}

export async function extractNotebookEntries(text: string, today: string): Promise<NotebookAIEntry[]> {
  return extractEntriesRPC({ data: { text, today } });
}

export type NotebookAIErrorCode = "paymentRequired" | "rateLimited" | "invalidOutput" | "unavailable";

/** RPC errors retain their typed name/status; raw provider messages are never shown in the UI. */
export function notebookAIErrorCode(error: unknown): NotebookAIErrorCode {
  const value = (error ?? {}) as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
    httpStatus?: unknown;
    status?: unknown;
  };
  const signature = [value.name, value.code, value.message]
    .filter((part): part is string => typeof part === "string")
    .join(" ");
  const status = Number(value.httpStatus ?? value.status);
  if (status === 402 || /PAYMENT_REQUIRED|payment_required/i.test(signature)) return "paymentRequired";
  if (status === 429 || /RATE_LIMITED|rate_limited/i.test(signature)) return "rateLimited";
  if (/INVALID_OUTPUT|REFUSED/i.test(signature)) return "invalidOutput";
  return "unavailable";
}

/** The extraction prompt must use the business's local today, never the server's UTC date. */
export function karachiToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        (current[j - 1] ?? Number.POSITIVE_INFINITY) + 1,
        (previous[j] ?? Number.POSITIVE_INFINITY) + 1,
        (previous[j - 1] ?? Number.POSITIVE_INFINITY) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? Number.POSITIVE_INFINITY;
}

/** Exact first, then a unique small edit-distance match; ambiguous spellings are never guessed. */
export function matchCustomer<T extends { id: string; name: string }>(name: string, customers: T[]): T | null {
  const normalized = normalizeName(name);
  if (!normalized) return null;
  const exact = customers.filter((customer) => normalizeName(customer.name) === normalized);
  if (exact.length === 1) return exact[0] ?? null;
  if (exact.length > 1) return null;

  const threshold = normalized.length <= 4 ? 1 : normalized.length <= 10 ? 2 : 3;
  const ranked = customers
    .map((customer) => ({ customer, distance: editDistance(normalized, normalizeName(customer.name)) }))
    .filter((candidate) => candidate.distance <= threshold)
    .sort((a, b) => a.distance - b.distance);
  const best = ranked[0];
  if (!best || ranked[1]?.distance === best.distance) return null;
  return best.customer;
}
