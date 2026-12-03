import "server-only";
import { requireUser } from "@/server/auth";
import { formatPerformance, personalRecords, summarizeWorkout, volumeLoad, type PersonalRecords, type SetRecord, type WorkoutSummary } from "@/lib/calc/workout";
import type { ExerciseType, MuscleGroup } from "@/lib/validation/workout";

export interface Exercise {
  id: string;
  name: string;
  nameEn: string | null;
  muscleGroup: MuscleGroup;
  equipment: string | null;
  exerciseType: ExerciseType | null;
  isBodyweight: boolean;
  instructions: string | null;
  notes: string | null;
  isOwn: boolean;
}

export interface WorkoutSet {
  id: string;
  setNumber: number;
  weightKg: number | null;
  reps: number | null;
  targetReps: number | null;
  rir: number | null;
  rpe: number | null;
  completed: boolean;
}

export interface WorkoutExercise {
  id: string;
  exercise: Exercise;
  position: number;
  restSeconds: number | null;
  notes: string | null;
  sets: WorkoutSet[];
  /** "50 kg × 6/6" from the most recent finished session, if any. */
  previous: string | null;
  previousSets: Array<{ weightKg: number; reps: number }>;
  records: PersonalRecords;
}

export interface WorkoutDetail {
  id: string;
  name: string;
  isTemplate: boolean;
  templateId: string | null;
  day: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string | null;
  exercises: WorkoutExercise[];
  summary: WorkoutSummary | null;
}

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Nepavyko įkelti: ${what} (${res.error.message})`);
  return res.data as T;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

type ExerciseRow = {
  id: string;
  user_id: string | null;
  name: string;
  name_en: string | null;
  muscle_group: string;
  equipment: string | null;
  exercise_type: string | null;
  is_bodyweight: boolean;
  instructions: string | null;
  notes: string | null;
};
const EX_COLS = "id, user_id, name, name_en, muscle_group, equipment, exercise_type, is_bodyweight, instructions, notes";
const toExercise = (r: ExerciseRow, uid: string): Exercise => ({
  id: r.id,
  name: r.name,
  nameEn: r.name_en,
  muscleGroup: r.muscle_group as MuscleGroup,
  equipment: r.equipment,
  exerciseType: (r.exercise_type as ExerciseType | null) ?? (r.is_bodyweight ? "bodyweight" : null),
  isBodyweight: r.is_bodyweight,
  instructions: r.instructions,
  notes: r.notes,
  isOwn: r.user_id === uid,
});

type SetRow = { id: string; set_number: number; weight_kg: unknown; reps: number | null; target_reps: number | null; rir: number | null; rpe: unknown; completed: boolean };
const SET_COLS = "id, set_number, weight_kg, reps, target_reps, rir, rpe, completed";
const toSet = (s: SetRow): WorkoutSet => ({
  id: s.id,
  setNumber: s.set_number,
  weightKg: num(s.weight_kg),
  reps: s.reps,
  targetReps: s.target_reps,
  rir: s.rir,
  rpe: num(s.rpe),
  completed: s.completed,
});
export const toRecord = (s: WorkoutSet): SetRecord => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, completed: s.completed });

export async function getExerciseLibrary(): Promise<Exercise[]> {
  const { user, supabase } = await requireUser();
  const rows = check(await supabase.from("exercise_library").select(EX_COLS).order("name"), "pratimai") as ExerciseRow[];
  return rows.map((r) => toExercise(r, user.id));
}

/**
 * Completed sets of each exercise from finished workouts (newest first),
 * excluding `excludeWorkoutId`. Grouped per exercise per workout.
 */
interface Session {
  workoutId: string;
  startedAt: string;
  day: string;
  sets: SetRecord[];
}

async function finishedSessions(exerciseIds: string[], excludeWorkoutId?: string): Promise<Map<string, Session[]>> {
  const { user, supabase } = await requireUser();
  if (exerciseIds.length === 0) return new Map();
  const workouts = check(
    await supabase
      .from("workouts")
      .select("id, started_at, day")
      .eq("user_id", user.id)
      .eq("is_template", false)
      .not("finished_at", "is", null)
      .order("started_at", { ascending: false })
      .limit(300),
    "treniruočių istorija",
  ) as Array<{ id: string; started_at: string; day: string | null }>;
  const ids = workouts.map((w) => w.id).filter((id) => id !== excludeWorkoutId);
  const startedById = new Map(workouts.map((w) => [w.id, w.started_at]));
  const dayById = new Map(workouts.map((w) => [w.id, w.day ?? w.started_at.slice(0, 10)]));
  if (ids.length === 0) return new Map();
  const rows = check(
    await supabase
      .from("workout_exercises")
      .select(`workout_id, exercise_id, workout_sets(${SET_COLS})`)
      .eq("user_id", user.id)
      .in("workout_id", ids)
      .in("exercise_id", exerciseIds),
    "pratimų istorija",
  ) as unknown as Array<{ workout_id: string; exercise_id: string; workout_sets: SetRow[] }>;

  const map = new Map<string, Session[]>();
  for (const r of rows) {
    const list = map.get(r.exercise_id) ?? [];
    const existing = list.find((x) => x.workoutId === r.workout_id);
    const sets = r.workout_sets.map(toSet).map(toRecord);
    if (existing) existing.sets.push(...sets);
    else list.push({ workoutId: r.workout_id, startedAt: startedById.get(r.workout_id) ?? "", day: dayById.get(r.workout_id) ?? "", sets });
    map.set(r.exercise_id, list);
  }
  for (const list of map.values()) list.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return map;
}

export async function getWorkout(id: string): Promise<WorkoutDetail | null> {
  const { user, supabase } = await requireUser();
  const w = check(
    await supabase
      .from("workouts")
      .select(`id, name, is_template, template_id, day, started_at, finished_at, notes, workout_exercises(id, position, rest_seconds, notes, exercise_library(${EX_COLS}), workout_sets(${SET_COLS}))`)
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    "treniruotė",
  ) as unknown as {
    id: string;
    name: string;
    is_template: boolean;
    template_id: string | null;
    day: string | null;
    started_at: string | null;
    finished_at: string | null;
    notes: string | null;
    workout_exercises: Array<{ id: string; position: number; rest_seconds: number | null; notes: string | null; exercise_library: ExerciseRow | null; workout_sets: SetRow[] }>;
  } | null;
  if (!w) return null;

  const wes = [...w.workout_exercises].filter((we) => we.exercise_library).sort((a, b) => a.position - b.position);
  const exerciseIds = [...new Set(wes.map((we) => we.exercise_library!.id))];
  const history = await finishedSessions(exerciseIds, w.id);

  const exercises: WorkoutExercise[] = wes.map((we) => {
    const ex = toExercise(we.exercise_library!, user.id);
    const sessions = history.get(ex.id) ?? [];
    const last = sessions[0]?.sets ?? [];
    const allSets = sessions.flatMap((s) => s.sets);
    return {
      id: we.id,
      exercise: ex,
      position: we.position,
      restSeconds: we.rest_seconds,
      notes: we.notes,
      sets: [...we.workout_sets].sort((a, b) => a.set_number - b.set_number).map(toSet),
      previous: last.some((s) => s.completed && s.reps > 0) ? formatPerformance(last) : null,
      previousSets: last.filter((s) => s.completed).map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
      records: personalRecords(allSets),
    };
  });

  const summary = w.finished_at
    ? summarizeWorkout({
        exercises: exercises.map((e) => ({ exerciseId: e.exercise.id, sets: e.sets.map(toRecord) })),
        previousByExercise: new Map(exerciseIds.map((id) => [id, history.get(id)?.[0]?.sets ?? []])),
        historyByExercise: new Map(exerciseIds.map((id) => [id, (history.get(id) ?? []).filter((s) => s.startedAt < (w.started_at ?? "")).flatMap((s) => s.sets)])),
        startedAt: w.started_at,
        finishedAt: w.finished_at,
      })
    : null;

  return {
    id: w.id,
    name: w.name,
    isTemplate: w.is_template,
    templateId: w.template_id,
    day: w.day,
    startedAt: w.started_at,
    finishedAt: w.finished_at,
    notes: w.notes,
    exercises,
    summary,
  };
}

export interface WorkoutListItem {
  id: string;
  name: string;
  day: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  exerciseNames: string[];
  completedSets: number;
  volumeKg: number;
}

export async function getWorkoutsOverview(): Promise<{ active: WorkoutListItem | null; templates: WorkoutListItem[]; history: WorkoutListItem[] }> {
  const { user, supabase } = await requireUser();
  const rows = check(
    await supabase
      .from("workouts")
      .select(`id, name, is_template, day, started_at, finished_at, created_at, workout_exercises(position, exercise_library(name), workout_sets(${SET_COLS}))`)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(60),
    "treniruotės",
  ) as unknown as Array<{
    id: string;
    name: string;
    is_template: boolean;
    day: string | null;
    started_at: string | null;
    finished_at: string | null;
    workout_exercises: Array<{ position: number; exercise_library: { name: string } | null; workout_sets: SetRow[] }>;
  }>;
  const toItem = (r: (typeof rows)[number]): WorkoutListItem => {
    const sets = r.workout_exercises.flatMap((we) => we.workout_sets.map(toSet).map(toRecord));
    return {
      id: r.id,
      name: r.name,
      day: r.day,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      exerciseNames: [...r.workout_exercises].sort((a, b) => a.position - b.position).flatMap((we) => (we.exercise_library ? [we.exercise_library.name] : [])),
      completedSets: sets.filter((s) => s.completed && s.reps > 0).length,
      volumeKg: Math.round(volumeLoad(sets)),
    };
  };
  const active = rows.find((r) => !r.is_template && r.started_at && !r.finished_at);
  return {
    active: active ? toItem(active) : null,
    templates: rows.filter((r) => r.is_template).map(toItem),
    history: rows.filter((r) => !r.is_template && r.finished_at).map(toItem),
  };
}

export interface ExerciseHistory {
  exercise: Exercise;
  records: PersonalRecords;
  sessions: Array<{ workoutId: string; date: string; performance: string; volumeKg: number }>;
}

export async function getExerciseHistory(exerciseId: string): Promise<ExerciseHistory | null> {
  const { user, supabase } = await requireUser();
  const row = check(await supabase.from("exercise_library").select(EX_COLS).eq("id", exerciseId).maybeSingle(), "pratimas") as ExerciseRow | null;
  if (!row) return null;
  const history = (await finishedSessions([exerciseId])).get(exerciseId) ?? [];
  return {
    exercise: toExercise(row, user.id),
    records: personalRecords(history.flatMap((s) => s.sets)),
    sessions: history
      .filter((s) => s.sets.some((x) => x.completed && x.reps > 0))
      .map((s) => ({ workoutId: s.workoutId, date: s.day, performance: formatPerformance(s.sets), volumeKg: Math.round(volumeLoad(s.sets)) })),
  };
}

/** Completed sets from the latest finished session of an exercise (pre-fills a newly added exercise). */
export async function lastSessionSets(exerciseId: string): Promise<Array<{ weightKg: number; reps: number }>> {
  const sessions = (await finishedSessions([exerciseId])).get(exerciseId) ?? [];
  return (sessions[0]?.sets ?? []).filter((s) => s.completed && s.reps > 0).map((s) => ({ weightKg: s.weightKg, reps: s.reps })).slice(0, 10);
}
