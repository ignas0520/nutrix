/**
 * Quick portion choices for "how much did you eat?" — so the common case is one
 * tap, no keyboard. Only real numbers are offered: the user's own last portion
 * and the package weight printed on the product (never a guessed serving).
 */

export interface PortionOption {
  grams: number;
  label: string;
  /** "last" = what the user logged last time, "package" = whole pack, "plain" = round amount. */
  kind: "last" | "package" | "plain";
}

const PLAIN = [50, 100, 150, 200, 300];

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10).replace(".", ","));

/**
 * Net weight in grams from a package label like "400 g", "0,5 kg", "2 x 125 g".
 * Volumes (ml, l) return null: converting them to grams would be a guess.
 */
export function parsePackageGrams(quantity: string | null | undefined): number | null {
  if (!quantity) return null;
  const q = quantity.toLowerCase().replace(",", ".").replace(/\s+/g, " ").trim();
  const multi = /^(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g)\b/.exec(q);
  if (multi) {
    const total = Number(multi[1]) * Number(multi[2]) * (multi[3] === "kg" ? 1000 : 1);
    return total > 0 && total <= 5000 ? Math.round(total) : null;
  }
  const single = /(\d+(?:\.\d+)?)\s*(kg|g)\b/.exec(q);
  if (!single) return null;
  const g = Number(single[1]) * (single[2] === "kg" ? 1000 : 1);
  return g > 0 && g <= 5000 ? Math.round(g) : null;
}

/** Last portion first, then the whole package, then round amounts (no duplicates). */
export function portionOptions(opts: { lastGrams?: number | null; packageGrams?: number | null }): PortionOption[] {
  const out: PortionOption[] = [];
  const seen = new Set<number>();
  const push = (o: PortionOption) => {
    if (!(o.grams > 0) || o.grams > 5000 || seen.has(o.grams)) return;
    seen.add(o.grams);
    out.push(o);
  };
  if (opts.lastGrams) push({ grams: opts.lastGrams, label: `Kaip praeitą kartą · ${fmt(opts.lastGrams)} g`, kind: "last" });
  if (opts.packageGrams) push({ grams: opts.packageGrams, label: `Visa pakuotė · ${fmt(opts.packageGrams)} g`, kind: "package" });
  for (const g of PLAIN) push({ grams: g, label: `${g} g`, kind: "plain" });
  return out;
}

/** Starting amount: what the user ate last time, else 100 g. */
export const defaultGrams = (lastGrams?: number | null) => fmt(lastGrams && lastGrams > 0 ? lastGrams : 100);
