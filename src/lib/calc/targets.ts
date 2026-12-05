import type { AgePolicy } from "@/lib/safety/age";
import { estimateBaseline, type ActivityLevel, type Sex } from "./energy";

/**
 * Suggested daily reference targets from the profile (height, latest weight,
 * age, sex, activity, goals). Numbers come from formulas here — the AI only
 * explains them. They are guidance, never limits. Under-18 / unknown age:
 * no calorie target (agePolicy), only protein, fibre, water and steps.
 */

export interface ProposedTargets {
  kcal: number | null;
  /** Baseline energy range the kcal number was derived from (adults only). */
  kcalRange: { low: number; high: number } | null;
  proteinG: number | null;
  fiberG: number;
  waterMl: number;
  steps: number;
  direction: "lose" | "maintain" | "gain";
  /** Plain-language reasons, one per number (shown and given to the AI). */
  reasons: string[];
  /** What's missing for a better proposal (e.g. no weight logged). */
  missing: string[];
}

const round = (n: number, step: number) => Math.round(n / step) * step;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const fmt = (n: number) => n.toLocaleString("lt-LT");

/** Minimum energy reference we ever suggest when losing fat (never a crash diet). */
const KCAL_FLOOR: Record<Sex, number> = { female: 1400, male: 1700, unspecified: 1550 };

export function proposeTargets(input: {
  policy: AgePolicy;
  weightKg: number | null;
  heightCm: number | null;
  sex: Sex;
  activityLevel: ActivityLevel | null;
  goals: readonly string[];
}): ProposedTargets {
  const { policy, weightKg, heightCm, sex, activityLevel, goals } = input;
  const adult = policy.group === "adult";
  const reasons: string[] = [];
  const missing: string[] = [];
  if (!weightKg) missing.push("svoris (įrašykite svėrimą)");
  if (!heightCm) missing.push("ūgis (profilyje)");
  if (!activityLevel) missing.push("aktyvumo lygis (profilyje)");
  if (policy.group === "unknown") missing.push("gimimo data (profilyje)");

  const direction: ProposedTargets["direction"] =
    adult && goals.includes("lose_fat") ? "lose" : goals.includes("build_muscle") ? "gain" : "maintain";

  // Energy: adults only, from the baseline range (lifestyle without logged workouts).
  let kcal: number | null = null;
  let kcalRange: ProposedTargets["kcalRange"] = null;
  const base = estimateBaseline({ policy, weightKg, heightCm, sex, activityLevel });
  if (policy.allowFormulaCalorieTargets && base.kind === "estimate") {
    kcalRange = { low: base.baseline.low, high: base.baseline.high };
    const mid = base.baseline.mid;
    if (direction === "lose") {
      kcal = Math.max(round(mid * 0.85, 50), round(base.bmr.mid * 1.1, 50), KCAL_FLOOR[sex]);
      reasons.push(`Energija ~${fmt(kcal)} kcal: apie 15 % mažiau nei jūsų kasdienis poreikis (~${fmt(round(mid, 50))} kcal) – švelnus tempas, ne griežta dieta.`);
    } else if (direction === "gain") {
      kcal = round(mid * 1.1, 50);
      reasons.push(`Energija ~${fmt(kcal)} kcal: apie 10 % daugiau nei kasdienis poreikis (~${fmt(round(mid, 50))} kcal) raumenims auginti.`);
    } else {
      kcal = round(mid, 50);
      reasons.push(`Energija ~${fmt(kcal)} kcal: jūsų apytikslis kasdienis poreikis (intervalas ${fmt(round(base.baseline.low, 50))}–${fmt(round(base.baseline.high, 50))} kcal).`);
    }
    kcal = clamp(kcal, 800, 6000);
    reasons.push("Treniruočių dienomis energijos poreikis didesnis – aktyvumą programa rodo atskirai.");
  } else if (!adult) {
    reasons.push(policy.group === "minor" ? "Kalorijų orientyro nesiūlome: augančiam organizmui svarbiau reguliarus, įvairus maistas." : "Kalorijų orientyrui reikia gimimo datos.");
  }

  // Protein: per kg body weight.
  let proteinG: number | null = null;
  if (weightKg) {
    const perKg = !adult ? 1.0 : direction !== "maintain" || goals.includes("performance") || goals.includes("improve_fitness") ? 1.6 : 1.2;
    proteinG = clamp(round(weightKg * perKg, 5), 40, 300);
    reasons.push(`Baltymai ~${proteinG} g: ${String(perKg).replace(".", ",")} g/kg kūno svorio${perKg >= 1.6 ? " – padeda išlaikyti ir auginti raumenis" : ""}.`);
  }

  // Fibre: ~14 g per 1000 kcal, within 25–45 g.
  const fiberG = kcal ? clamp(round((kcal / 1000) * 14, 1), 25, 45) : sex === "male" && adult ? 30 : 25;
  reasons.push(`Skaidulos ~${fiberG} g: daržovės, vaisiai, ankštiniai, viso grūdo produktai.`);

  // Water: ~33 ml per kg, 1.5–4 l (food water not counted).
  const waterMl = weightKg ? clamp(round(weightKg * 33, 100), 1500, 4000) : 2000;
  reasons.push(`Vanduo ~${fmt(waterMl)} ml${weightKg ? " (apie 33 ml/kg)" : ""}; karštą dieną ar sportuojant – daugiau.`);

  // Steps: start from current lifestyle.
  const steps = !adult ? 10000 : activityLevel === "sedentary" || activityLevel === "light" || !activityLevel ? 7000 : activityLevel === "moderate" ? 8000 : 10000;
  reasons.push(`Žingsniai ${fmt(steps)}: pasiekiamas orientyras pagal jūsų aktyvumą${!adult ? " (vaikams ir paaugliams – bent 60 min judėjimo per dieną)" : ""}.`);

  return { kcal, kcalRange, proteinG, fiberG, waterMl, steps, direction, reasons, missing };
}

/** "Liko 650 kcal" / "Orientyras pasiektas" — over a target is never shown as a failure. */
export function remainingLabel(value: number, target: number | null, unit: string): string | null {
  if (!target || target <= 0) return null;
  const left = Math.round(target - value);
  if (left > 0) return `liko ${fmt(left)}${unit ? ` ${unit}` : ""}`;
  return "orientyras pasiektas";
}
