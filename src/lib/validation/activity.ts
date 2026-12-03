import { z } from "zod";
import { ACTIVITY_TYPES } from "@/lib/calc/activity";
import { isoDate, uuid } from "@/lib/validation/nutrition";

export const ACTIVITY_LABELS: Record<(typeof ACTIVITY_TYPES)[number], string> = {
  walking: "Ėjimas",
  running: "Bėgimas",
  cycling: "Dviratis",
  swimming: "Plaukimas",
  football: "Futbolas",
  basketball: "Krepšinis",
  gym: "Sporto salė",
  pe_class: "Kūno kultūros pamoka",
  other: "Kita veikla",
};

export const INTENSITY_OPTIONS = [
  { value: "light", label: "Lengvas", hint: "Galite laisvai kalbėti ir dainuoti" },
  { value: "moderate", label: "Vidutinis", hint: "Galite kalbėti, bet ne dainuoti" },
  { value: "vigorous", label: "Intensyvus", hint: "Sunku pasakyti daugiau nei kelis žodžius" },
] as const;

/** Activities done on foot — their steps may already be in the day's step count. */
export const ON_FOOT_TYPES: readonly string[] = ["walking", "running", "football", "basketball", "pe_class"];

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export const activitySchema = z
  .object({
    id: uuid.optional(),
    date: isoDate,
    type: z.enum(ACTIVITY_TYPES, { error: "Pasirinkite veiklą." }),
    customName: z
      .string()
      .trim()
      .max(80, { error: "Ne daugiau kaip 80 simbolių." })
      .optional()
      .transform((v) => (v ? v : null)),
    durationMin: z.preprocess(
      toNumber,
      z
        .number({ error: "Įveskite trukmę minutėmis." })
        .int({ error: "Įveskite sveiką minučių skaičių." })
        .min(1, { error: "Trukmė: nuo 1 iki 600 min." })
        .max(600, { error: "Trukmė: nuo 1 iki 600 min." }),
    ),
    intensity: z.enum(["light", "moderate", "vigorous"], { error: "Pasirinkite intensyvumą." }),
    /** true / false / null ("nežinau") — only meaningful for on-foot activities. */
    stepsIncluded: z.boolean().nullable().default(null),
    notes: z
      .string()
      .trim()
      .max(1000, { error: "Ne daugiau kaip 1000 simbolių." })
      .optional()
      .transform((v) => (v ? v : null)),
  })
  .superRefine((v, ctx) => {
    if (v.type === "other" && !v.customName) {
      ctx.addIssue({ code: "custom", path: ["customName"], message: "Įrašykite, kokia tai veikla." });
    }
  })
  .transform((v) => ({ ...v, stepsIncluded: ON_FOOT_TYPES.includes(v.type) ? v.stepsIncluded : null }));

export type ActivityInput = z.input<typeof activitySchema>;

export const stepsForDateSchema = z.object({
  date: isoDate,
  steps: z.preprocess(
    toNumber,
    z
      .number({ error: "Įveskite žingsnių skaičių." })
      .int({ error: "Įveskite sveiką skaičių." })
      .min(0, { error: "Žingsnių skaičius turi būti tarp 0 ir 100 000." })
      .max(100000, { error: "Žingsnių skaičius turi būti tarp 0 ir 100 000." }),
  ),
});
