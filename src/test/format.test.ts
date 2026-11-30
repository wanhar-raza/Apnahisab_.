import { describe, expect, it } from "vitest";
import { formatPKR, parseAmount } from "@/lib/format";

describe("PKR formatting", () => {
  it("writes Rs with Pakistani digit grouping and no currency symbol", () => {
    expect(formatPKR(25000)).toBe("Rs 25,000");
    expect(formatPKR(250000)).toBe("Rs 2,50,000");
    expect(formatPKR(12345678.5)).toBe("Rs 1,23,45,678.50");
    expect(formatPKR(0)).toBe("Rs 0");
  });
});

describe("amount rule", () => {
  it("accepts amounts above 0 with at most 2 decimals", () => {
    expect(parseAmount("5000")).toBe(5000);
    expect(parseAmount("10.25")).toBe(10.25);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("1.234")).toBeNull();
    expect(parseAmount("-5")).toBeNull();
  });
});
