import { z } from "zod";
import { validatePer100g } from "@/lib/calc/nutrition";
import { cleanBarcode, isValidGtin } from "@/lib/barcode";

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];
export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Pusryčiai",
  lunch: "Pietūs",
  dinner: "Vakarienė",
  snack: "Užkandžiai",
};

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

const range = (min: number, max: number, msg: string) => z.number({ error: msg }).min(min, { error: msg }).max(max, { error: msg });
const num = (min: number, max: number, msg: string) => z.preprocess(toNumber, range(min, max, msg));
const optNum = (min: number, max: number, msg: string) => z.preprocess(toNumber, range(min, max, msg).optional());

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Neteisinga data." });
export const uuid = z.uuid({ error: "Neteisingas identifikatorius." });
export const mealType = z.enum(MEAL_TYPES, { error: "Pasirinkite valgymą." });
export const grams = num(1, 5000, "Kiekis turi būti tarp 1 ir 5000 g.");

const per100 = (label: string, max: number) => num(0, max, `${label}: nuo 0 iki ${max} g / 100 g.`);

export const foodSchema = z
  .object({
    name: z.string().trim().min(1, { error: "Įveskite pavadinimą." }).max(200, { error: "Per ilgas pavadinimas." }),
    brand: z
      .string()
      .trim()
      .max(120, { error: "Per ilgas gamintojo pavadinimas." })
      .optional()
      .transform((v) => (v ? v : null)),
    preparation: z.enum(["raw", "cooked", "na"]).default("na"),
    barcode: z
      .string()
      .optional()
      .transform((v) => (v ? cleanBarcode(v) : null))
      .refine((v) => v === null || isValidGtin(v), { error: "Neteisingas brūkšninis kodas. Patikrinkite skaitmenis." }),
    kcal: num(0, 950, "Energija: nuo 0 iki 950 kcal / 100 g."),
    protein: per100("Baltymai", 100),
    carbs: per100("Angliavandeniai", 100),
    fat: per100("Riebalai", 100),
    fiber: optNum(0, 100, "Skaidulos: nuo 0 iki 100 g / 100 g."),
  })
  .superRefine((v, ctx) => {
    if (v.protein + v.carbs + v.fat > 100.5) {
      ctx.addIssue({ code: "custom", path: ["carbs"], message: "Baltymų, angliavandenių ir riebalų suma negali viršyti 100 g." });
    }
  });
export type FoodInput = z.input<typeof foodSchema>;
export type FoodData = z.output<typeof foodSchema>;

/** Non-blocking warnings shown before saving (e.g. kcal not matching macros). */
export function foodWarnings(v: FoodData): string[] {
  const issues = validatePer100g({ kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, fiber: v.fiber ?? null });
  return issues.includes("kcal_macro_mismatch")
    ? ["Energija nelabai atitinka baltymų, angliavandenių ir riebalų kiekį. Patikrinkite etiketę (alkoholis ir poliolai gali paaiškinti skirtumą)."]
    : [];
}

export const addItemSchema = z.object({ date: isoDate, mealType, foodId: uuid, grams });
export const updateItemSchema = z.object({ itemId: uuid, grams });

export const recipeSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, { error: "Įveskite recepto pavadinimą." }).max(120, { error: "Per ilgas pavadinimas." }),
  servings: num(0.5, 100, "Porcijų skaičius: nuo 0,5 iki 100."),
  cookedWeightG: optNum(1, 20000, "Pagaminto patiekalo svoris: nuo 1 iki 20 000 g."),
  instructions: z.string().trim().max(10000).optional().transform((v) => (v ? v : null)),
  items: z
    .array(z.object({ foodId: uuid, grams: num(1, 20000, "Ingrediento kiekis: nuo 1 iki 20 000 g.") }))
    .min(1, { error: "Pridėkite bent vieną ingredientą." })
    .max(60, { error: "Daugiausia 60 ingredientų." }),
});
export type RecipeInput = z.input<typeof recipeSchema>;

export const logRecipeSchema = z.object({
  recipeId: uuid,
  date: isoDate,
  mealType,
  servings: num(0.25, 20, "Porcijos: nuo 0,25 iki 20."),
});

export const saveTemplateSchema = z.object({
  mealId: uuid,
  name: z.string().trim().min(1, { error: "Įveskite pavadinimą." }).max(120),
});

export const useTemplateSchema = z.object({
  templateId: uuid,
  date: isoDate,
  mealType,
  /** Optional per-item amounts chosen in the preview; grams null = leave that item out. */
  amounts: z.array(z.object({ index: z.number().int().min(0).max(99), grams: grams.nullable() })).max(100).optional(),
});
export const copyMealSchema = z.object({ fromDate: isoDate, toDate: isoDate, mealType });

/** Diary dates: any past day, up to today (Vilnius). */
export function isAllowedDiaryDate(date: string, today: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && date >= "2000-01-01";
}

/** A diary item just deleted, sent back by "Atšaukti" to restore it exactly as it was. */
const n100 = (max: number) => z.number().finite().min(0).max(max);
export const restoreItemSchema = z.object({
  mealId: uuid,
  foodId: uuid.nullable(),
  recipeId: uuid.nullable(),
  grams: z.number().finite().gt(0).max(5000),
  name: z.string().min(1).max(250),
  per100: z.object({ kcal: n100(950), protein: n100(100), carbs: n100(100), fat: n100(100), fiber: n100(100).nullable() }),
  isEstimate: z.boolean(),
  aiConfidence: z.number().min(0).max(1).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type RestoreItemInput = z.infer<typeof restoreItemSchema>;
