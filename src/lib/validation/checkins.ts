import { z } from "zod";
import { isoDate } from "@/lib/validation/nutrition";

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const scale = (label: string) =>
  z.preprocess(toNumber, z.number({ error: `${label}: pasirinkite nuo 1 iki 5.` }).int().min(1, { error: `${label}: nuo 1 iki 5.` }).max(5, { error: `${label}: nuo 1 iki 5.` }).optional());

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Ne daugiau kaip ${max} simbolių.` })
    .optional()
    .transform((v) => (v ? v : null));

export const morningSchema = z
  .object({
    date: isoDate,
    sleepHours: z.preprocess(toNumber, z.number({ error: "Miegas: nuo 0 iki 24 val." }).min(0, { error: "Miegas: nuo 0 iki 24 val." }).max(24, { error: "Miegas: nuo 0 iki 24 val." }).optional()),
    sleepQuality: scale("Miego kokybė"),
    energy: scale("Energija"),
    mood: text(300),
    soreness: scale("Raumenų skausmas"),
    painNotes: text(1000),
    plannedWorkout: text(300),
    weightKg: z.preprocess(toNumber, z.number({ error: "Svoris: nuo 25 iki 300 kg." }).min(25, { error: "Svoris: nuo 25 iki 300 kg." }).max(300, { error: "Svoris: nuo 25 iki 300 kg." }).optional()),
    notes: text(2000),
  })
  .superRefine((v, ctx) => {
    const { date: _d, ...rest } = v;
    void _d;
    if (Object.values(rest).every((x) => x === undefined || x === null)) {
      ctx.addIssue({ code: "custom", path: ["sleepHours"], message: "Atsakykite bent į vieną klausimą." });
    }
  });
export type MorningInput = z.input<typeof morningSchema>;
export type MorningData = z.output<typeof morningSchema>;

export const eveningSchema = z
  .object({
    date: isoDate,
    /** true = done, false = skipped, null = none planned / not answered */
    workoutDone: z.boolean().nullable().optional(),
    energy: scale("Energija"),
    nutritionRating: scale("Mityba"),
    mealSatisfaction: scale("Pasitenkinimas valgiais"),
    mood: text(300),
    painNotes: text(1000),
    wentWell: text(1000),
    improveTomorrow: text(1000),
  })
  .superRefine((v, ctx) => {
    const { date: _d, ...rest } = v;
    void _d;
    if (Object.values(rest).every((x) => x === undefined || x === null)) {
      ctx.addIssue({ code: "custom", path: ["energy"], message: "Atsakykite bent į vieną klausimą." });
    }
  });
export type EveningInput = z.input<typeof eveningSchema>;
export type EveningData = z.output<typeof eveningSchema>;

export const MOOD_CHIPS = ["Puikiai", "Gerai", "Ramiai", "Pavargęs", "Įsitempęs", "Liūdnai"] as const;
