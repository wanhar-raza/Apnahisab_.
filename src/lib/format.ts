// PKR formatting with Pakistani (lakh) digit grouping: Rs 25,000 / Rs 2,50,000. Never a currency symbol.
export function formatPKR(amount: number, opts: { decimals?: boolean } = {}): string {
  const negative = amount < 0;
  const abs = Math.abs(amount);
  const hasFraction = opts.decimals ?? Math.round(abs * 100) % 100 !== 0;
  const fixed = abs.toFixed(hasFraction ? 2 : 0);
  const [intPart = "0", frac] = fixed.split(".");
  let grouped = intPart;
  if (intPart.length > 3) {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
    grouped = `${rest},${last3}`;
  }
  return `${negative ? "-" : ""}Rs ${grouped}${frac ? `.${frac}` : ""}`;
}

/** Valid amount: a number >= min with at most 2 decimals. */
export function parseAmount(input: string, min = 0.01): number | null {
  const trimmed = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n >= min ? n : null;
}
