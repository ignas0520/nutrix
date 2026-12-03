import { z } from "zod";
import { uuid } from "@/lib/validation/nutrition";

/** Display order. "arms" stays for custom exercises created before biceps/triceps were split. */
export const MUSCLE_GROUPS = ["chest", "back", "shoulders", "biceps", "triceps", "arms", "legs", "glutes", "calves", "core", "full_body", "cardio", "other"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];
export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: "Krūtinė",
  back: "Nugara",
  shoulders: "Pečiai",
  biceps: "Bicepsai",
  triceps: "Tricepsai",
  arms: "Rankos (kita)",
  legs: "Kojos",
  glutes: "Sėdmenys",
  calves: "Blauzdos",
  core: "Pilvo presas ir korpusas",
  full_body: "Visas kūnas",
  cardio: "Kardio",
  other: "Kita",
};
/** Groups offered when creating a new exercise ("arms" is legacy only). */
export const SELECTABLE_MUSCLE_GROUPS = MUSCLE_GROUPS.filter((g) => g !== "arms");

export const EXERCISE_TYPES = ["free_weight", "machine", "cable", "bodyweight"] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];
export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  free_weight: "Laisvieji svoriai",
  machine: "Treniruoklis",
  cable: "Kabelis",
  bodyweight: "Kūno svoris",
};

/** Lithuanian labels for built-in equipment codes; custom free-text equipment is shown as typed. */
export const EQUIPMENT_LABELS: Record<string, string> = {
  barbell: "Štanga",
  dumbbell: "Hanteliai",
  ez_bar: "EZ grifas",
  kettlebell: "Svarstis",
  machine: "Treniruoklis",
  smith_machine: "Smito treniruoklis",
  cable: "Kabelis",
  bodyweight: "Kūno svoris",
  ab_wheel: "Pilvo ratukas",
  band: "Pasipriešinimo guma",
};
export const equipmentLabel = (e: string | null): string | null => (e ? (EQUIPMENT_LABELS[e] ?? e) : null);

/** Searchable text for an exercise: both names, group, equipment and type in Lithuanian and as codes. */
export function exerciseSearchText(e: { name: string; nameEn: string | null; muscleGroup: string; equipment: string | null; exerciseType: string | null }): string {
  return [
    e.name,
    e.nameEn,
    MUSCLE_LABELS[e.muscleGroup as MuscleGroup],
    e.equipment,
    equipmentLabel(e.equipment),
    e.exerciseType ? EXERCISE_TYPE_LABELS[e.exerciseType as ExerciseType] : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** One line under an exercise name, e.g. "Krūtinė · Štanga · Bench press". */
export function exerciseMeta(e: { nameEn: string | null; muscleGroup: string; equipment: string | null }, withGroup = true): string {
  return [withGroup ? (MUSCLE_LABELS[e.muscleGroup as MuscleGroup] ?? e.muscleGroup) : null, equipmentLabel(e.equipment), e.nameEn].filter(Boolean).join(" · ");
}

function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return null; // explicit clear
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

const optNullable = (schema: z.ZodNumber) => z.preprocess(toNumber, schema.nullable().optional());

/** Partial update of one set; only provided fields change. */
export const setUpdateSchema = z.object({
  setId: uuid,
  weightKg: optNullable(z.number({ error: "Svoris: nuo 0 iki 1000 kg." }).min(0, { error: "Svoris: nuo 0 iki 1000 kg." }).max(1000, { error: "Svoris: nuo 0 iki 1000 kg." })),
  reps: optNullable(z.number({ error: "Kartojimai: nuo 0 iki 500." }).int({ error: "Kartojimai – sveikas skaičius." }).min(0, { error: "Kartojimai: nuo 0 iki 500." }).max(500, { error: "Kartojimai: nuo 0 iki 500." })),
  rir: optNullable(z.number({ error: "RIR: nuo 0 iki 10." }).int({ error: "RIR – sveikas skaičius." }).min(0).max(10)),
  rpe: optNullable(z.number({ error: "RPE: nuo 1 iki 10." }).min(1).max(10)),
  completed: z.boolean().optional(),
});

export const exerciseSchema = z.object({
  name: z.string().trim().min(1, { error: "Įveskite pratimo pavadinimą." }).max(120, { error: "Per ilgas pavadinimas." }),
  muscleGroup: z.enum(SELECTABLE_MUSCLE_GROUPS as [MuscleGroup, ...MuscleGroup[]], { error: "Pasirinkite raumenų grupę." }),
  equipment: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => (v ? v : null)),
  exerciseType: z.enum(EXERCISE_TYPES, { error: "Pasirinkite pratimo tipą." }),
});

export const workoutNameSchema = z.string().trim().min(1, { error: "Įveskite pavadinimą." }).max(120, { error: "Per ilgas pavadinimas." });

export const restSecondsSchema = z.number().int().min(0).max(1800);

export const notesSchema = z
  .string()
  .trim()
  .max(1000, { error: "Ne daugiau kaip 1000 simbolių." })
  .transform((v) => (v ? v : null));
