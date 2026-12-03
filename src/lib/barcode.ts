import { z } from "zod";
import { validatePer100g } from "@/lib/calc/nutrition";

/** Strip spaces/dashes a user might type. */
export function cleanBarcode(input: string): string {
  return input.replace(/[\s-]/g, "");
}

/**
 * GTIN-8/12/13/14 check digit (mod 10). Scanners occasionally misread a
 * digit; a failed checksum means "read again", not "product not found".
 */
export function isValidGtin(code: string): boolean {
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  let sum = 0;
  // Weights 3,1,3,1… from the rightmost (non-check) digit.
  for (let i = digits.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) sum += digits[i]! * w;
  return (10 - (sum % 10)) % 10 === check;
}

/* ───────────── Open Food Facts v3 normalisation ───────────── */

const optNum = z.preprocess((v) => (v === "" || v === null ? undefined : typeof v === "string" ? Number(v) : v), z.number().finite().nonnegative().optional());

const offProductSchema = z
  .object({
    code: z.string().optional(),
    product_name: z.string().optional(),
    product_name_lt: z.string().optional(),
    product_name_en: z.string().optional(),
    generic_name: z.string().optional(),
    brands: z.string().optional(),
    quantity: z.string().optional(),
    nutrition_data_per: z.string().optional(),
    nutriments: z
      .object({
        "energy-kcal_100g": optNum,
        "energy-kj_100g": optNum,
        energy_100g: optNum, // kJ
        proteins_100g: optNum,
        carbohydrates_100g: optNum,
        fat_100g: optNum,
        fiber_100g: optNum,
        sugars_100g: optNum,
        salt_100g: optNum,
      })
      .partial()
      .optional(),
  })
  .passthrough();

export interface ScannedProduct {
  barcode: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  per100: {
    kcal: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
    fiber: number | null;
    sugar: number | null;
    salt: number | null;
  };
  /** Core values (kcal, protein, carbs, fat) present per 100 g. */
  complete: boolean;
  missing: Array<"kcal" | "protein" | "carbs" | "fat" | "name">;
  /** Plausibility issues (e.g. kcal not matching macros) — user should check. */
  warnings: string[];
  source: "off";
}

const r = (n: number | undefined, d = 2) => (n === undefined ? null : Math.round(n * 10 ** d) / 10 ** d);

/** Turn an OFF v3 `product` object into our shape. Never invents values. */
export function normalizeOffProduct(raw: unknown, barcode: string): ScannedProduct {
  const p = offProductSchema.parse(raw ?? {});
  const n = p.nutriments ?? {};
  // Values in OFF are per 100 g unless the product only has per-serving data.
  const per100Available = !p.nutrition_data_per || p.nutrition_data_per === "100g";
  const kcal =
    n["energy-kcal_100g"] ??
    (n["energy-kj_100g"] !== undefined ? n["energy-kj_100g"] / 4.184 : n.energy_100g !== undefined ? n.energy_100g / 4.184 : undefined);

  const per100 = per100Available
    ? {
        kcal: r(kcal, 0),
        protein: r(n.proteins_100g),
        carbs: r(n.carbohydrates_100g),
        fat: r(n.fat_100g),
        fiber: r(n.fiber_100g),
        sugar: r(n.sugars_100g),
        salt: r(n.salt_100g),
      }
    : { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugar: null, salt: null };

  const name = (p.product_name_lt || p.product_name || p.product_name_en || p.generic_name || "").trim();
  const missing: ScannedProduct["missing"] = [];
  if (!name) missing.push("name");
  for (const k of ["kcal", "protein", "carbs", "fat"] as const) if (per100[k] === null) missing.push(k);

  const warnings: string[] = [];
  if (!per100Available) warnings.push("Gamintojas pateikė vertes tik porcijai, ne 100 g. Įveskite 100 g vertes iš etiketės.");
  if (per100.kcal !== null && per100.protein !== null && per100.carbs !== null && per100.fat !== null) {
    const issues = validatePer100g({ kcal: per100.kcal, protein: per100.protein, carbs: per100.carbs, fat: per100.fat, fiber: per100.fiber });
    if (issues.includes("macros_exceed_100g") || issues.includes("kcal_too_high") || issues.includes("negative_or_invalid")) {
      warnings.push("Duomenys atrodo klaidingi (pvz. maistinių medžiagų daugiau nei 100 g). Patikrinkite pagal etiketę.");
    } else if (issues.includes("kcal_macro_mismatch")) {
      warnings.push("Energija nelabai atitinka baltymų, angliavandenių ir riebalų kiekį. Verta patikrinti etiketę.");
    }
  }

  return {
    barcode,
    name: name.slice(0, 200),
    brand: p.brands ? p.brands.split(",")[0]!.trim().slice(0, 120) || null : null,
    quantity: p.quantity?.trim() || null,
    per100,
    complete: missing.length === 0,
    missing,
    warnings,
    source: "off",
  };
}

export type LookupResult =
  | { status: "local"; foodId: string }
  | { status: "found"; product: ScannedProduct }
  | { status: "not_found"; barcode: string }
  | { status: "invalid"; message: string }
  | { status: "error"; message: string };
