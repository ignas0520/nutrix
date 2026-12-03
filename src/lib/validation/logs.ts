import { z } from "zod";

/** Form text → number ("1 500", "72,4"); empty → undefined. */
function toNumber(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return v;
  const s = String(v).trim().replace(",", ".").replace(/\s/g, "");
  if (s === "") return undefined;
  const num = Number(s);
  return Number.isFinite(num) ? num : NaN;
}

export const waterSchema = z.object({
  ml: z.preprocess(
    toNumber,
    z
      .number({ error: "Įveskite kiekį mililitrais." })
      .int({ error: "Įveskite sveiką skaičių." })
      .min(1, { error: "Kiekis turi būti tarp 1 ir 3000 ml." })
      .max(3000, { error: "Kiekis turi būti tarp 1 ir 3000 ml." }),
  ),
});

export const stepsSchema = z.object({
  steps: z.preprocess(
    toNumber,
    z
      .number({ error: "Įveskite žingsnių skaičių." })
      .int({ error: "Įveskite sveiką skaičių." })
      .min(0, { error: "Žingsnių skaičius turi būti tarp 0 ir 100 000." })
      .max(100000, { error: "Žingsnių skaičius turi būti tarp 0 ir 100 000." }),
  ),
});

export const weightSchema = z.object({
  weightKg: z.preprocess(
    toNumber,
    z
      .number({ error: "Įveskite svorį." })
      .min(25, { error: "Svoris turi būti tarp 25 ir 300 kg." })
      .max(300, { error: "Svoris turi būti tarp 25 ir 300 kg." })
      .transform((x) => Math.round(x * 100) / 100),
  ),
});

export interface LogResult {
  status: "success" | "error";
  message?: string;
  fieldError?: string;
}
