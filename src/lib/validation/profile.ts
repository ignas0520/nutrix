import { z } from "zod";
import { ageOn } from "@/lib/date";
import {
  ACTIVITY_LEVEL_OPTIONS,
  DIET_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
  values,
  type ActivityLevel,
  type Diet,
  type Goal,
  type Sex,
} from "@/lib/profile-options";

/** Lithuania's age of digital consent (GDPR art. 8) is 14. */
export const MIN_AGE = 14;
export const MAX_AGE = 100;

/**
 * Form text → number. Accepts "72,5" / "72.5"; strips spaces ("12 000" — the
 * Lithuanian thousands separator); empty → undefined; garbage → NaN (fails).
 */
function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

const numberIn = (min: number, max: number, range: string, required?: string, int = false) => {
  const n = z.number({ error: required ?? range }).min(min, { error: range }).max(max, { error: range });
  return int ? n.int({ error: range }) : n;
};

const requiredNumber = (min: number, max: number, range: string, required: string, int = false) =>
  z.preprocess(toNumber, numberIn(min, max, range, required, int));

const optionalNumber = (min: number, max: number, range: string, int = false) =>
  z.preprocess(toNumber, numberIn(min, max, range, undefined, int).optional());

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Field-level schema; age rules that need "today" are added by makeProfileSchema. */
export const profileFieldsSchema = z.object({
  displayName: z
    .string({ error: "Įveskite vardą arba slapyvardį." })
    .trim()
    .min(1, { error: "Įveskite vardą arba slapyvardį." })
    .max(60, { error: "Ne daugiau kaip 60 simbolių." }),
  dateOfBirth: z.string({ error: "Įveskite gimimo datą." }).regex(ISO, { error: "Įveskite gimimo datą." }),
  sex: z.enum(values(SEX_OPTIONS)).default("unspecified"),
  heightCm: requiredNumber(100, 250, "Ūgis turi būti tarp 100 ir 250 cm.", "Įveskite ūgį."),
  weightKg: requiredNumber(25, 300, "Svoris turi būti tarp 25 ir 300 kg.", "Įveskite svorį."),
  bodyFatPct: optionalNumber(3, 60, "Riebalų procentas turi būti tarp 3 ir 60 %."),
  activityLevel: z.enum(values(ACTIVITY_LEVEL_OPTIONS), { error: "Pasirinkite aktyvumo lygį." }),
  avgDailySteps: optionalNumber(0, 50000, "Žingsnių skaičius turi būti tarp 0 ir 50 000.", true),
  workoutsPerWeek: requiredNumber(
    0,
    14,
    "Nuo 0 iki 14 kartų per savaitę.",
    "Pasirinkite, kiek kartų per savaitę sportuojate.",
    true,
  ),
  goals: z
    .array(z.enum(values(GOAL_OPTIONS)))
    .min(1, { error: "Pasirinkite bent vieną tikslą." })
    .max(3, { error: "Pasirinkite ne daugiau kaip 3 tikslus." }),
  dietaryPreferences: z.array(z.enum(values(DIET_OPTIONS))).max(7).default([]),
  allergies: z
    .array(z.string().trim().min(1).max(40, { error: "Ne daugiau kaip 40 simbolių vienam įrašui." }))
    .max(15, { error: "Ne daugiau kaip 15 įrašų." })
    .default([])
    .transform((a) => [...new Set(a)]),
});

/** What the form holds while editing: text for numbers, everything optional. */
export interface ProfileInput {
  displayName?: string;
  dateOfBirth?: string;
  sex?: Sex;
  heightCm?: string | number;
  weightKg?: string | number;
  bodyFatPct?: string | number;
  activityLevel?: ActivityLevel;
  avgDailySteps?: string | number;
  workoutsPerWeek?: string | number;
  goals?: Goal[];
  dietaryPreferences?: Diet[];
  allergies?: string[];
}
export type ProfileData = z.output<typeof profileFieldsSchema>;

/** Full schema: adds age limits and the minor-safety rule on goals. */
export function makeProfileSchema(today: string) {
  return profileFieldsSchema.superRefine((v, ctx) => {
    if (!ISO.test(v.dateOfBirth)) return;
    if (v.dateOfBirth > today) {
      ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Gimimo data negali būti ateityje." });
      return;
    }
    const age = ageOn(v.dateOfBirth, today);
    if (age < MIN_AGE) {
      ctx.addIssue({
        code: "custom",
        path: ["dateOfBirth"],
        message: `NUTRIX galima naudotis nuo ${MIN_AGE} metų.`,
      });
    } else if (age > MAX_AGE) {
      ctx.addIssue({ code: "custom", path: ["dateOfBirth"], message: "Patikrinkite gimimo datą." });
    }
    if (age < 18 && v.goals.includes("lose_fat")) {
      ctx.addIssue({
        code: "custom",
        path: ["goals"],
        message: "Iki 18 metų NUTRIX nenustato svorio mažinimo tikslų. Pasirinkite kitą tikslą.",
      });
    }
  });
}

/** Wizard steps → fields validated on that step. */
export const ONBOARDING_STEPS = [
  { id: "about", title: "Apie jus", fields: ["displayName", "dateOfBirth", "sex"] },
  { id: "body", title: "Kūnas", fields: ["heightCm", "weightKg", "bodyFatPct"] },
  { id: "activity", title: "Aktyvumas", fields: ["activityLevel", "avgDailySteps", "workoutsPerWeek"] },
  { id: "goals", title: "Tikslai ir mityba", fields: ["goals", "dietaryPreferences"] },
  { id: "allergies", title: "Alergijos", fields: ["allergies"] },
] as const satisfies readonly { id: string; title: string; fields: readonly (keyof ProfileInput)[] }[];

/**
 * Validate only the fields of one step (plus the full age rules on step 1
 * and the minor goal rule on the goals step), returning field errors.
 */
export function validateStep(stepIndex: number, input: Partial<ProfileInput>, today: string): Record<string, string> {
  const step = ONBOARDING_STEPS[stepIndex];
  if (!step) return {};
  const mask = Object.fromEntries(step.fields.map((f) => [f, true])) as Partial<Record<keyof ProfileInput, true>>;
  const errors: Record<string, string> = {};
  const r = profileFieldsSchema.pick(mask).safeParse(input);
  if (!r.success) {
    for (const issue of r.error.issues) {
      const k = String(issue.path[0]);
      errors[k] ??= issue.message;
    }
  }
  // Cross-field rules from the full schema, limited to this step's fields.
  const full = makeProfileSchema(today).safeParse({ ...FULL_DEFAULTS, ...input });
  if (!full.success) {
    for (const issue of full.error.issues) {
      const k = String(issue.path[0]);
      if (issue.code === "custom" && (step.fields as readonly string[]).includes(k)) errors[k] ??= issue.message;
    }
  }
  return errors;
}

/** Placeholder-free defaults used only to evaluate cross-field rules per step. */
const FULL_DEFAULTS: ProfileInput = {
  displayName: "x",
  dateOfBirth: "2000-01-01",
  sex: "unspecified",
  heightCm: 170,
  weightKg: 70,
  activityLevel: "light",
  workoutsPerWeek: 0,
  goals: ["habits"],
};
