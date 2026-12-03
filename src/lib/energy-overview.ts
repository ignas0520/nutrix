/**
 * Energy & activity context for a day (spec §11). Deliberately NOT a
 * "calories in vs out" ledger: it shows estimates as ranges, explains their
 * uncertainty, and never turns exercise into a food allowance.
 */
import type { AgePolicy } from "@/lib/safety/age";
import { addRanges, estimateBaseline, type ActivityLevel, type Range, type Sex } from "@/lib/calc/energy";
import type { ActivitySummary } from "@/lib/calc/activity";

export interface ActivityMinutes {
  /** Moderate + vigorous minutes (vigorous counted once, as logged). */
  mvpa: number;
  light: number;
}

export interface WeekActivity {
  /** MVPA minutes over the last 7 days, including today. */
  mvpaMinutes: number;
  daysWithSteps: number;
  avgSteps: number | null;
}

export type EnergyOverview =
  | {
      kind: "adult_estimate";
      baseline: Range;
      additional: Range;
      total: Range;
      intakeKcal: number | null;
      notes: string[];
      guideline: Guideline;
    }
  | {
      kind: "no_numbers";
      reason: "minor" | "age_unknown" | "missing_data";
      intakeKcal: number | null;
      notes: string[];
      guideline: Guideline;
    };

export interface Guideline {
  label: string;
  current: number;
  /** Lower/upper reference (WHO 2020). Not a target to "earn". */
  low: number;
  high: number | null;
  unit: string;
  met: boolean;
}

/**
 * WHO 2020 physical-activity guidelines:
 *  - 5–17 y: average ≥ 60 min/day moderate-to-vigorous.
 *  - adults: 150–300 min/week moderate (or 75–150 vigorous).
 */
export function activityGuideline(policy: AgePolicy, todayMvpa: number, week: WeekActivity): Guideline {
  if (policy.group === "adult") {
    return {
      label: "Vidutinio ir didelio intensyvumo veikla per 7 dienas",
      current: week.mvpaMinutes,
      low: 150,
      high: 300,
      unit: "min",
      met: week.mvpaMinutes >= 150,
    };
  }
  return {
    label: "Vidutinio ir didelio intensyvumo veikla šiandien",
    current: todayMvpa,
    low: 60,
    high: null,
    unit: "min",
    met: todayMvpa >= 60,
  };
}

export function buildEnergyOverview(input: {
  policy: AgePolicy;
  weightKg: number | null;
  heightCm: number | null;
  sex: Sex;
  activityLevel: ActivityLevel | null;
  activity: ActivitySummary;
  todayMinutes: ActivityMinutes;
  week: WeekActivity;
  intakeKcal: number | null;
}): EnergyOverview {
  const guideline = activityGuideline(input.policy, input.todayMinutes.mvpa, input.week);
  const baseline = estimateBaseline({
    policy: input.policy,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    sex: input.sex,
    activityLevel: input.activityLevel,
  });

  if (baseline.kind === "not_applicable") {
    const notes =
      baseline.reason === "minor"
        ? [
            "Augančiam organizmui NUTRIX neskaičiuoja kalorijų poreikio ir neverčia judėjimo į maisto kiekį.",
            "Svarbiausia – reguliarūs, įvairūs valgiai ir pakankamai baltymų, ypač aktyviomis dienomis.",
          ]
        : baseline.notes;
    return { kind: "no_numbers", reason: baseline.reason, intakeKcal: input.intakeKcal, notes, guideline };
  }

  const total = addRanges(baseline.baseline, input.activity.additionalKcal);
  const notes = [
    ...baseline.notes,
    "Papildomas aktyvumas įvertintas pagal žingsnius virš įprastos dienos ir įrašytas veiklas, be dvigubo skaičiavimo.",
    "Tai kontekstas, ne norma: kūno svorio tendencija per kelias savaites pasako daugiau nei vienos dienos skaičiai.",
  ];
  if (input.intakeKcal !== null && input.intakeKcal > 0 && input.intakeKcal < total.low * 0.5) {
    notes.push("Įrašyta gerokai mažiau nei įvertintas poreikis – galbūt dar ne viską įrašėte.");
  }
  return {
    kind: "adult_estimate",
    baseline: baseline.baseline,
    additional: input.activity.additionalKcal,
    total,
    intakeKcal: input.intakeKcal,
    notes,
    guideline,
  };
}

/** Split logged activities into WHO-style minute buckets. */
export function activityMinutes(activities: ReadonlyArray<{ durationMin: number; intensity: string }>): ActivityMinutes {
  let mvpa = 0;
  let light = 0;
  for (const a of activities) {
    if (a.intensity === "light") light += a.durationMin;
    else mvpa += a.durationMin;
  }
  return { mvpa, light };
}
