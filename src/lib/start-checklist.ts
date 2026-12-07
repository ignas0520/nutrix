/**
 * First-run "Pradėk čia" checklist. Each step is done when a real row exists
 * (nothing is ticked by hand), so it also teaches where things live. Daily
 * targets have their own card (GoalSetupCard), so they are not repeated here.
 */

export interface StartFacts {
  hasGoals: boolean;
  hasFood: boolean;
  hasScan: boolean;
  hasWater: boolean;
  hasCheckin: boolean;
  hasWorkout: boolean;
}

export interface StartStep {
  id: keyof StartFacts;
  label: string;
  hint: string;
  /** Link target; "dialog:*" steps open an in-place dialog instead. */
  href: string;
  done: boolean;
}

export function startSteps(f: StartFacts): StartStep[] {
  return [
    { id: "hasFood", label: "Įrašyk pirmą valgį", hint: "Paieška, nuotrauka arba mėgstami", href: "/nutrition/add", done: f.hasFood },
    { id: "hasScan", label: "Nuskenuok produktą", hint: "Brūkšninis kodas ant pakuotės", href: "/scanner", done: f.hasScan },
    { id: "hasWater", label: "Užfiksuok vandenį", hint: "Viena stiklinė – vienas paspaudimas", href: "dialog:water", done: f.hasWater },
    { id: "hasCheckin", label: "Užpildyk savijautos apklausą", hint: "Miegas, energija – minutė laiko", href: "/checkin", done: f.hasCheckin },
    { id: "hasWorkout", label: "Užbaik pirmą treniruotę", hint: "Arba pridėk pavyzdinį šabloną", href: "/workouts", done: f.hasWorkout },
  ];
}

export const allDone = (steps: readonly StartStep[]) => steps.every((s) => s.done);
