export interface SetRecord {
  weightKg: number;
  reps: number;
  completed: boolean;
}

/** Epley estimated one-rep max. Unreliable above ~12 reps, so returns null there. */
export function estimated1RM(weightKg: number, reps: number): number | null {
  if (reps <= 0 || weightKg < 0) return null;
  if (reps === 1) return weightKg;
  if (reps > 12) return null;
  return weightKg * (1 + reps / 30);
}

const done = (sets: readonly SetRecord[]) => sets.filter((s) => s.completed && s.reps > 0);

/** "50 kg × 6/6": reps at the top working weight. */
export function formatPerformance(sets: readonly SetRecord[]): string {
  const d = done(sets);
  if (d.length === 0) return "—";
  const top = Math.max(...d.map((s) => s.weightKg));
  const reps = d.filter((s) => s.weightKg === top).map((s) => s.reps);
  if (top === 0) return `Kūno svoris × ${reps.join("/")}`;
  const w = Number.isInteger(top) ? String(top) : top.toFixed(1).replace(".", ",");
  return `${w} kg × ${reps.join("/")}`;
}

export type ProgressStatus =
  | { status: "new" }
  | { status: "improved"; by: "weight" | "reps" | "estimated_1rm" }
  | { status: "same" }
  | { status: "regressed" };

function bestE1RM(sets: readonly SetRecord[]): number {
  return Math.max(0, ...sets.map((s) => estimated1RM(s.weightKg, s.reps) ?? 0));
}

/**
 * Compare this session's sets with the previous session of the same exercise.
 * Observational only: never modifies the user's plan.
 */
export function compareSessions(previous: readonly SetRecord[], current: readonly SetRecord[]): ProgressStatus {
  const p = done(previous);
  const c = done(current);
  if (p.length === 0) return { status: "new" };
  if (c.length === 0) return { status: "same" };
  const pTop = Math.max(...p.map((s) => s.weightKg));
  const cTop = Math.max(...c.map((s) => s.weightKg));
  if (cTop > pTop) return { status: "improved", by: "weight" };
  if (cTop === pTop) {
    const pReps = p.filter((s) => s.weightKg === pTop).reduce((n, s) => n + s.reps, 0);
    const cReps = c.filter((s) => s.weightKg === cTop).reduce((n, s) => n + s.reps, 0);
    if (cReps > pReps) return { status: "improved", by: "reps" };
    return cReps === pReps ? { status: "same" } : { status: "regressed" };
  }
  return bestE1RM(c) > bestE1RM(p) ? { status: "improved", by: "estimated_1rm" } : { status: "regressed" };
}

export interface PersonalRecords {
  heaviestKg: number | null;
  bestE1RM: number | null;
  mostRepsAtHeaviest: number | null;
}

export function personalRecords(history: readonly SetRecord[]): PersonalRecords {
  const d = done(history);
  if (d.length === 0) return { heaviestKg: null, bestE1RM: null, mostRepsAtHeaviest: null };
  const heaviest = Math.max(...d.map((s) => s.weightKg));
  const e = bestE1RM(d);
  return {
    heaviestKg: heaviest,
    bestE1RM: e > 0 ? Math.round(e * 10) / 10 : null,
    mostRepsAtHeaviest: Math.max(...d.filter((s) => s.weightKg === heaviest).map((s) => s.reps)),
  };
}

/** Total weight lifted in completed sets (kg × reps). Bodyweight sets add 0. */
export function volumeLoad(sets: readonly SetRecord[]): number {
  return done(sets).reduce((sum, s) => sum + s.weightKg * s.reps, 0);
}

export interface NewRecords {
  heaviest: boolean;
  e1rm: boolean;
  repsAtHeaviest: boolean;
}

/**
 * Which personal records this session beats, compared with all earlier
 * sessions. A first-ever session sets no "records" (nothing to beat).
 */
export function detectNewRecords(previous: PersonalRecords, current: readonly SetRecord[]): NewRecords {
  const cur = personalRecords(current);
  const none = { heaviest: false, e1rm: false, repsAtHeaviest: false };
  if (previous.heaviestKg === null || cur.heaviestKg === null) return none;
  return {
    heaviest: cur.heaviestKg > previous.heaviestKg,
    e1rm: cur.bestE1RM !== null && previous.bestE1RM !== null && cur.bestE1RM > previous.bestE1RM,
    repsAtHeaviest:
      cur.heaviestKg === previous.heaviestKg &&
      cur.mostRepsAtHeaviest !== null &&
      previous.mostRepsAtHeaviest !== null &&
      cur.mostRepsAtHeaviest > previous.mostRepsAtHeaviest,
  };
}

export interface ExerciseSummary {
  exerciseId: string;
  previous: string | null;
  current: string;
  progress: ProgressStatus;
  records: NewRecords;
  volumeKg: number;
  completedSets: number;
}

export interface WorkoutSummary {
  exercises: ExerciseSummary[];
  totalVolumeKg: number;
  completedSets: number;
  durationMin: number | null;
  recordCount: number;
}

/** Post-workout summary: progress vs last time and new records. Observational only. */
export function summarizeWorkout(input: {
  exercises: ReadonlyArray<{ exerciseId: string; sets: readonly SetRecord[] }>;
  previousByExercise: ReadonlyMap<string, readonly SetRecord[]>;
  historyByExercise: ReadonlyMap<string, readonly SetRecord[]>;
  startedAt: string | null;
  finishedAt: string | null;
}): WorkoutSummary {
  const exercises = input.exercises.map((e) => {
    const prev = input.previousByExercise.get(e.exerciseId) ?? [];
    const records = detectNewRecords(personalRecords(input.historyByExercise.get(e.exerciseId) ?? []), e.sets);
    return {
      exerciseId: e.exerciseId,
      previous: prev.length ? formatPerformance(prev) : null,
      current: formatPerformance(e.sets),
      progress: compareSessions(prev, e.sets),
      records,
      volumeKg: Math.round(volumeLoad(e.sets)),
      completedSets: done(e.sets).length,
    };
  });
  const durationMin =
    input.startedAt && input.finishedAt
      ? Math.max(0, Math.round((Date.parse(input.finishedAt) - Date.parse(input.startedAt)) / 60_000))
      : null;
  return {
    exercises,
    totalVolumeKg: exercises.reduce((s, e) => s + e.volumeKg, 0),
    completedSets: exercises.reduce((s, e) => s + e.completedSets, 0),
    durationMin,
    recordCount: exercises.filter((e) => e.records.heaviest || e.records.e1rm || e.records.repsAtHeaviest).length,
  };
}

/** Seconds left on a rest timer that ends at `endAt` (ms epoch). Robust to tab sleep. */
export function restRemaining(endAt: number, now: number): number {
  return Math.max(0, Math.ceil((endAt - now) / 1000));
}

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Mid-workout: does ticking this set set a new personal record that the
 * already-done sets of this session had not? Returns what to celebrate, once.
 * `history` = records from earlier finished sessions (none → nothing to beat).
 */
export function recordFromSet(
  history: PersonalRecords,
  doneBefore: readonly SetRecord[],
  set: { weightKg: number; reps: number },
): { kind: "heaviest" | "e1rm" | "repsAtHeaviest"; text: string } | null {
  const before = detectNewRecords(history, doneBefore);
  const after = detectNewRecords(history, [...doneBefore, { ...set, completed: true }]);
  const kg = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
  if (after.heaviest && (!before.heaviest || set.weightKg > Math.max(...doneBefore.filter((s) => s.completed).map((s) => s.weightKg))))
    return { kind: "heaviest", text: `Naujas svorio rekordas: ${kg(set.weightKg)} kg` };
  if (after.repsAtHeaviest && !before.repsAtHeaviest) return { kind: "repsAtHeaviest", text: `Rekordas: ${kg(set.weightKg)} kg × ${set.reps}` };
  if (after.e1rm && !before.e1rm) {
    const e = estimated1RM(set.weightKg, set.reps);
    return { kind: "e1rm", text: `Naujas 1RM įvertis${e ? `: ~${kg(e)} kg` : ""}` };
  }
  return null;
}
