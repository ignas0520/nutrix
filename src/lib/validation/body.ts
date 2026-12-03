import { z } from "zod";
import { isoDate, uuid } from "@/lib/validation/nutrition";

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const opt = (min: number, max: number, msg: string) =>
  z.preprocess(toNumber, z.number({ error: msg }).min(min, { error: msg }).max(max, { error: msg }).optional());

const cm = (label: string) => opt(10, 300, `${label}: nuo 10 iki 300 cm.`);

export const CUSTOM_NAME_MAX = 30;
export const CUSTOM_MAX = 10;

export const bodyEntrySchema = z
  .object({
    id: uuid.optional(),
    date: isoDate,
    weightKg: opt(25, 300, "Svoris: nuo 25 iki 300 kg."),
    bodyFatPct: opt(3, 60, "Riebalai: nuo 3 iki 60 %."),
    waistCm: cm("Juosmuo"),
    chestCm: cm("Krūtinė"),
    armCm: opt(10, 100, "Ranka: nuo 10 iki 100 cm."),
    thighCm: opt(10, 150, "Šlaunis: nuo 10 iki 150 cm."),
    custom: z
      .array(
        z.object({
          name: z.string().trim().min(1, { error: "Įveskite matavimo pavadinimą." }).max(CUSTOM_NAME_MAX, { error: `Pavadinimas iki ${CUSTOM_NAME_MAX} simbolių.` }),
          value: z.preprocess(toNumber, z.number({ error: "Įveskite reikšmę cm." }).min(1, { error: "Reikšmė: nuo 1 iki 300 cm." }).max(300, { error: "Reikšmė: nuo 1 iki 300 cm." })),
        }),
      )
      .max(CUSTOM_MAX, { error: `Daugiausia ${CUSTOM_MAX} papildomų matavimų.` })
      .default([]),
    notes: z
      .string()
      .trim()
      .max(1000, { error: "Ne daugiau kaip 1000 simbolių." })
      .optional()
      .transform((v) => (v ? v : null)),
    photoPath: z.string().max(300).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    const hasValue = [v.weightKg, v.bodyFatPct, v.waistCm, v.chestCm, v.armCm, v.thighCm].some((x) => x !== undefined) || v.custom.length > 0 || !!v.photoPath;
    if (!hasValue) ctx.addIssue({ code: "custom", path: ["weightKg"], message: "Įveskite bent vieną matavimą arba pridėkite nuotrauką." });
    const names = v.custom.map((c) => c.name.toLowerCase());
    if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", path: ["custom"], message: "Matavimų pavadinimai kartojasi." });
  })
  .transform((v) => ({ ...v, customRecord: Object.fromEntries(v.custom.map((c) => [c.name, Math.round(c.value * 10) / 10])) as Record<string, number> }));

export type BodyEntryInput = z.input<typeof bodyEntrySchema>;

/** Photos must live in the user's own folder of the progress-photos bucket. */
export function isOwnPhotoPath(path: string, userId: string): boolean {
  return /^[0-9a-f-]{36}\/[\w.-]{1,120}\.(jpe?g|png|webp)$/i.test(path) && path.startsWith(`${userId}/`);
}
