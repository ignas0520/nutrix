/**
 * Optional example templates. They are suggestions only: nothing is created
 * until the user adds one, and the copy is theirs to change or delete.
 * Exercises are referenced by built-in library `slug`; reps are targets, no
 * weights (the user chooses them).
 */
export interface SuggestedTemplate {
  id: "upper" | "lower" | "full";
  name: string;
  description: string;
  exercises: Array<{ slug: string; sets: number; reps: number; restSeconds: number }>;
}

export const SUGGESTED_TEMPLATES: readonly SuggestedTemplate[] = [
  {
    id: "upper",
    name: "Viršus",
    description: "Krūtinė, nugara, pečiai ir rankos",
    exercises: [
      { slug: "bench-press", sets: 3, reps: 8, restSeconds: 120 },
      { slug: "lat-pulldown", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "dumbbell-shoulder-press", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "seated-cable-row", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "biceps-curl", sets: 2, reps: 12, restSeconds: 60 },
      { slug: "triceps-pushdown", sets: 2, reps: 12, restSeconds: 60 },
    ],
  },
  {
    id: "lower",
    name: "Apačia",
    description: "Kojos, sėdmenys ir liemuo",
    exercises: [
      { slug: "back-squat", sets: 3, reps: 8, restSeconds: 150 },
      { slug: "romanian-deadlift", sets: 3, reps: 10, restSeconds: 120 },
      { slug: "leg-press", sets: 3, reps: 12, restSeconds: 90 },
      { slug: "seated-leg-curl", sets: 3, reps: 12, restSeconds: 60 },
      { slug: "standing-calf-raise", sets: 3, reps: 15, restSeconds: 60 },
      { slug: "plank", sets: 3, reps: 1, restSeconds: 60 },
    ],
  },
  {
    id: "full",
    name: "Visas kūnas",
    description: "Pagrindiniai judesiai vienoje treniruotėje",
    exercises: [
      { slug: "goblet-squat", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "dumbbell-bench-press", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "one-arm-dumbbell-row", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "dumbbell-romanian-deadlift", sets: 3, reps: 10, restSeconds: 90 },
      { slug: "push-up", sets: 2, reps: 10, restSeconds: 60 },
      { slug: "plank", sets: 2, reps: 1, restSeconds: 60 },
    ],
  },
];

export const suggestionById = (id: unknown) => SUGGESTED_TEMPLATES.find((s) => s.id === id) ?? null;
