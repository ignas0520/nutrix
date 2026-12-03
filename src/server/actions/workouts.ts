"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/server/auth";
import { toVilniusDate } from "@/lib/date";
import { uuid } from "@/lib/validation/nutrition";
import { exerciseSchema, notesSchema, restSecondsSchema, setUpdateSchema, workoutNameSchema } from "@/lib/validation/workout";
import { suggestionById } from "@/lib/workout-suggestions";
import { lastSessionSets } from "@/server/dal/workouts";
import type { ActionResult } from "./nutrition";

const fail = (message: string, fieldErrors?: Record<string, string>): ActionResult<never> => ({ status: "error", message, fieldErrors });

function refresh(workoutId?: string) {
  if (workoutId) revalidatePath(`/workouts/${workoutId}`);
  revalidatePath("/workouts");
  revalidatePath("/dashboard");
  revalidatePath("/activity");
}

const DEFAULT_WORKOUT_NAME = () => {
  const d = new Intl.DateTimeFormat("lt-LT", { weekday: "long", timeZone: "Europe/Vilnius" }).format(new Date());
  return `Treniruotė – ${d}`;
};

async function ownWorkout(supabase: SupabaseClient, userId: string, workoutId: string) {
  const { data } = await supabase.from("workouts").select("id, is_template, finished_at").eq("id", workoutId).eq("user_id", userId).maybeSingle();
  return data as { id: string; is_template: boolean; finished_at: string | null } | null;
}

/** Start an empty workout or one copied from a template. Only one can be in progress. */
export async function startWorkout(templateId?: unknown): Promise<ActionResult<{ id: string }>> {
  const { user, supabase } = await requireUser();
  const active = await supabase
    .from("workouts")
    .select("id")
    .eq("user_id", user.id)
    .eq("is_template", false)
    .not("started_at", "is", null)
    .is("finished_at", null)
    .limit(1)
    .maybeSingle();
  if (active.data) return { status: "success", message: "Tęsiama pradėta treniruotė.", data: { id: active.data.id as string } };

  let tplName: string | null = null;
  let tplExercises: Array<{ exercise_id: string; position: number; rest_seconds: number | null; notes: string | null; workout_sets: Array<{ set_number: number; weight_kg: unknown; reps: number | null }> }> = [];
  if (templateId !== undefined) {
    const id = uuid.safeParse(templateId);
    if (!id.success) return fail("Neteisingas šablonas.");
    const tpl = await supabase
      .from("workouts")
      .select("name, workout_exercises(exercise_id, position, rest_seconds, notes, workout_sets(set_number, weight_kg, reps))")
      .eq("id", id.data)
      .eq("user_id", user.id)
      .eq("is_template", true)
      .maybeSingle();
    if (tpl.error || !tpl.data) return fail("Šablonas nerastas.");
    tplName = tpl.data.name as string;
    tplExercises = tpl.data.workout_exercises as typeof tplExercises;
  }

  const created = await supabase
    .from("workouts")
    .insert({
      user_id: user.id,
      name: tplName ?? DEFAULT_WORKOUT_NAME(),
      template_id: templateId ?? null,
      day: toVilniusDate(),
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (created.error) return fail("Nepavyko pradėti treniruotės.");
  const workoutId = created.data.id as string;

  for (const te of [...tplExercises].sort((a, b) => a.position - b.position)) {
    const we = await supabase
      .from("workout_exercises")
      .insert({ user_id: user.id, workout_id: workoutId, exercise_id: te.exercise_id, position: te.position, rest_seconds: te.rest_seconds, notes: te.notes })
      .select("id")
      .single();
    if (we.error) continue;
    const sets = [...te.workout_sets].sort((a, b) => a.set_number - b.set_number);
    if (sets.length) {
      // Template values are a starting point the user adjusts; nothing is marked done.
      await supabase.from("workout_sets").insert(
        sets.map((s, i) => ({
          user_id: user.id,
          workout_exercise_id: we.data.id,
          set_number: i + 1,
          weight_kg: s.weight_kg,
          reps: s.reps,
          target_reps: s.reps,
          completed: false,
        })),
      );
    }
  }
  refresh();
  return { status: "success", data: { id: workoutId } };
}

export async function createTemplate(name: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = workoutNameSchema.safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Neteisingas pavadinimas.");
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("workouts").insert({ user_id: user.id, name: parsed.data, is_template: true }).select("id").single();
  if (error) return fail("Nepavyko sukurti šablono.");
  refresh();
  return { status: "success", data: { id: data.id as string } };
}

export async function renameWorkout(workoutId: unknown, name: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutId);
  const n = workoutNameSchema.safeParse(name);
  if (!id.success || !n.success) return fail(n.error?.issues[0]?.message ?? "Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("workouts").update({ name: n.data }).eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko pervadinti.");
  refresh(id.data);
  return { status: "success" };
}

export async function addExercise(workoutId: unknown, exerciseId: unknown): Promise<ActionResult> {
  const wid = uuid.safeParse(workoutId);
  const eid = uuid.safeParse(exerciseId);
  if (!wid.success || !eid.success) return fail("Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  if (!(await ownWorkout(supabase, user.id, wid.data))) return fail("Treniruotė nerasta.");
  // RLS: only shared or own exercises are visible.
  const ex = await supabase.from("exercise_library").select("id").eq("id", eid.data).maybeSingle();
  if (!ex.data) return fail("Pratimas nerastas.");
  const last = await supabase
    .from("workout_exercises")
    .select("position")
    .eq("workout_id", wid.data)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const position = ((last.data?.position as number | undefined) ?? -1) + 1;
  const we = await supabase
    .from("workout_exercises")
    .insert({ user_id: user.id, workout_id: wid.data, exercise_id: eid.data, position, rest_seconds: 90 })
    .select("id")
    .single();
  if (we.error) return fail("Nepavyko pridėti pratimo.");
  // Start from what the user did last time (un-ticked, editable); first time: one empty set.
  const prevSets = await lastSessionSets(eid.data);
  const plan: Array<{ weightKg: number | null; reps: number | null }> = prevSets.length ? prevSets : [{ weightKg: null, reps: null }];
  await supabase
    .from("workout_sets")
    .insert(plan.map((p, i) => ({ user_id: user.id, workout_exercise_id: we.data.id, set_number: i + 1, weight_kg: p.weightKg, reps: p.reps, target_reps: p.reps, completed: false })));
  refresh(wid.data);
  return { status: "success", message: prevSets.length ? `Serijos užpildytos pagal praeitą kartą (${prevSets.length}).` : undefined };
}

export async function removeExercise(workoutExerciseId: unknown, workoutId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutExerciseId);
  const wid = uuid.safeParse(workoutId);
  if (!id.success || !wid.success) return fail("Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("workout_exercises").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko pašalinti.");
  refresh(wid.data);
  return { status: "success", message: "Pratimas pašalintas." };
}

/** New set copies the previous set's weight and reps (a common starting point). */
export async function addSet(workoutExerciseId: unknown, workoutId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutExerciseId);
  const wid = uuid.safeParse(workoutId);
  if (!id.success || !wid.success) return fail("Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const last = await supabase
    .from("workout_sets")
    .select("set_number, weight_kg, reps")
    .eq("workout_exercise_id", id.data)
    .eq("user_id", user.id)
    .order("set_number", { ascending: false })
    .limit(1)
    .maybeSingle();
  const n = ((last.data?.set_number as number | undefined) ?? 0) + 1;
  if (n > 50) return fail("Daugiausia 50 serijų.");
  const { error } = await supabase.from("workout_sets").insert({
    user_id: user.id,
    workout_exercise_id: id.data,
    set_number: n,
    weight_kg: last.data?.weight_kg ?? null,
    reps: last.data?.reps ?? null,
    completed: false,
  });
  if (error) return fail("Nepavyko pridėti serijos.");
  refresh(wid.data);
  return { status: "success" };
}

export async function deleteSet(setId: unknown, workoutId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(setId);
  const wid = uuid.safeParse(workoutId);
  if (!id.success || !wid.success) return fail("Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("workout_sets").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko ištrinti serijos.");
  refresh(wid.data);
  return { status: "success" };
}

export async function updateSet(input: unknown, workoutId: unknown): Promise<ActionResult> {
  const parsed = setUpdateSchema.safeParse(input);
  const wid = uuid.safeParse(workoutId);
  if (!parsed.success || !wid.success) {
    return fail(parsed.error?.issues[0]?.message ?? "Neteisingi duomenys.");
  }
  const { setId, weightKg, reps, rir, rpe, completed } = parsed.data;
  const patch: Record<string, unknown> = {};
  if (weightKg !== undefined) patch.weight_kg = weightKg;
  if (reps !== undefined) patch.reps = reps;
  if (rir !== undefined) patch.rir = rir;
  if (rpe !== undefined) patch.rpe = rpe;
  if (completed !== undefined) patch.completed = completed;
  if (Object.keys(patch).length === 0) return { status: "success" };
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase.from("workout_sets").update(patch).eq("id", setId).eq("user_id", user.id).select("id");
  if (error || !data?.length) return fail("Nepavyko išsaugoti serijos.");
  refresh(wid.data);
  return { status: "success" };
}

export async function updateExerciseMeta(workoutExerciseId: unknown, workoutId: unknown, meta: { notes?: unknown; restSeconds?: unknown }): Promise<ActionResult> {
  const id = uuid.safeParse(workoutExerciseId);
  const wid = uuid.safeParse(workoutId);
  if (!id.success || !wid.success) return fail("Neteisingi duomenys.");
  const patch: Record<string, unknown> = {};
  if (meta.notes !== undefined) {
    const n = notesSchema.safeParse(meta.notes);
    if (!n.success) return fail(n.error.issues[0]?.message ?? "Per ilgos pastabos.");
    patch.notes = n.data;
  }
  if (meta.restSeconds !== undefined) {
    const r = restSecondsSchema.safeParse(meta.restSeconds);
    if (!r.success) return fail("Poilsis: nuo 0 iki 30 min.");
    patch.rest_seconds = r.data;
  }
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("workout_exercises").update(patch).eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko išsaugoti.");
  refresh(wid.data);
  return { status: "success" };
}

export async function finishWorkout(workoutId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutId);
  if (!id.success) return fail("Neteisinga treniruotė.");
  const { user, supabase } = await requireUser();
  const w = await ownWorkout(supabase, user.id, id.data);
  if (!w || w.is_template) return fail("Treniruotė nerasta.");
  if (w.finished_at) return { status: "success" };
  const { error } = await supabase.from("workouts").update({ finished_at: new Date().toISOString() }).eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko užbaigti treniruotės.");
  refresh(id.data);
  return { status: "success", message: "Treniruotė užbaigta. Puikus darbas!" };
}

export async function deleteWorkout(workoutId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutId);
  if (!id.success) return fail("Neteisinga treniruotė.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("workouts").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return fail("Nepavyko ištrinti.");
  refresh();
  return { status: "success", message: "Ištrinta." };
}

/** Copy a workout's exercises and sets into a new template. Never edits an existing template. */
export async function saveAsTemplate(workoutId: unknown, name: unknown): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(workoutId);
  const n = workoutNameSchema.safeParse(name);
  if (!id.success || !n.success) return fail(n.error?.issues[0]?.message ?? "Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const src = await supabase
    .from("workouts")
    .select("workout_exercises(exercise_id, position, rest_seconds, notes, workout_sets(set_number, weight_kg, reps, completed))")
    .eq("id", id.data)
    .eq("user_id", user.id)
    .maybeSingle();
  if (src.error || !src.data) return fail("Treniruotė nerasta.");
  const tpl = await supabase.from("workouts").insert({ user_id: user.id, name: n.data, is_template: true }).select("id").single();
  if (tpl.error) return fail("Nepavyko sukurti šablono.");
  const exercises = src.data.workout_exercises as Array<{ exercise_id: string; position: number; rest_seconds: number | null; notes: string | null; workout_sets: Array<{ set_number: number; weight_kg: unknown; reps: number | null; completed: boolean }> }>;
  for (const e of exercises) {
    const we = await supabase
      .from("workout_exercises")
      .insert({ user_id: user.id, workout_id: tpl.data.id, exercise_id: e.exercise_id, position: e.position, rest_seconds: e.rest_seconds, notes: e.notes })
      .select("id")
      .single();
    if (we.error) continue;
    const sets = [...e.workout_sets].sort((a, b) => a.set_number - b.set_number);
    if (sets.length) {
      await supabase.from("workout_sets").insert(
        sets.map((s, i) => ({ user_id: user.id, workout_exercise_id: we.data.id, set_number: i + 1, weight_kg: s.weight_kg, reps: s.reps, completed: false })),
      );
    }
  }
  refresh();
  return { status: "success", message: `Šablonas „${n.data}“ išsaugotas.`, data: { id: tpl.data.id as string } };
}

export async function createExercise(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return fail(Object.values(fieldErrors)[0] ?? "Neteisingi duomenys.", fieldErrors);
  }
  const v = parsed.data;
  const { user, supabase } = await requireUser();
  const { data, error } = await supabase
    .from("exercise_library")
    .insert({
      user_id: user.id,
      name: v.name,
      muscle_group: v.muscleGroup,
      equipment: v.equipment,
      exercise_type: v.exerciseType,
      is_bodyweight: v.exerciseType === "bodyweight",
    })
    .select("id")
    .single();
  if (error) return fail("Nepavyko sukurti pratimo.");
  revalidatePath("/workouts", "layout");
  return { status: "success", message: `Pratimas „${v.name}“ sukurtas.`, data: { id: data.id as string } };
}

export async function deleteExercise(exerciseId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(exerciseId);
  if (!id.success) return fail("Neteisingas pratimas.");
  const { user, supabase } = await requireUser();
  const { error } = await supabase.from("exercise_library").delete().eq("id", id.data).eq("user_id", user.id);
  if (error?.code === "23503") return fail("Pratimas naudojamas treniruotėse, todėl jo ištrinti negalima.");
  if (error) return fail("Nepavyko ištrinti.");
  revalidatePath("/workouts", "layout");
  return { status: "success", message: "Pratimas ištrintas." };
}

/** Duplicate a template (or any own workout) into a new template named "<name> (kopija)". */
export async function duplicateTemplate(templateId: unknown): Promise<ActionResult<{ id: string }>> {
  const id = uuid.safeParse(templateId);
  if (!id.success) return fail("Neteisingas šablonas.");
  const { user, supabase } = await requireUser();
  const w = await supabase.from("workouts").select("name").eq("id", id.data).eq("user_id", user.id).maybeSingle();
  if (!w.data) return fail("Šablonas nerastas.");
  const name = `${w.data.name as string} (kopija)`.slice(0, 120);
  return saveAsTemplate(id.data, name);
}

/** Move an exercise one place up or down inside its workout/template. */
export async function moveExercise(workoutExerciseId: unknown, workoutId: unknown, direction: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(workoutExerciseId);
  const wid = uuid.safeParse(workoutId);
  if (!id.success || !wid.success || (direction !== "up" && direction !== "down")) return fail("Neteisingi duomenys.");
  const { user, supabase } = await requireUser();
  const res = await supabase.from("workout_exercises").select("id, position").eq("workout_id", wid.data).eq("user_id", user.id).order("position");
  if (res.error || !res.data) return fail("Nepavyko perkelti.");
  const list = res.data as Array<{ id: string; position: number }>;
  const i = list.findIndex((x) => x.id === id.data);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return { status: "success" };
  // Renumber 0..n-1 with the two swapped (positions may have gaps).
  const order = list.map((x) => x.id);
  [order[i], order[j]] = [order[j]!, order[i]!];
  for (const [pos, weId] of order.entries()) {
    const { error } = await supabase.from("workout_exercises").update({ position: pos }).eq("id", weId).eq("user_id", user.id);
    if (error) return fail("Nepavyko perkelti.");
  }
  refresh(wid.data);
  return { status: "success" };
}

/** Create the user's own template from an optional suggestion (built-in exercises by slug). */
export async function addSuggestedTemplate(suggestionId: unknown): Promise<ActionResult<{ id: string }>> {
  const s = suggestionById(suggestionId);
  if (!s) return fail("Pasiūlymas nerastas.");
  const { user, supabase } = await requireUser();
  const lib = await supabase.from("exercise_library").select("id, slug").is("user_id", null).in("slug", s.exercises.map((e) => e.slug));
  if (lib.error) return fail("Nepavyko įkelti pratimų.");
  const bySlug = new Map((lib.data as Array<{ id: string; slug: string }>).map((r) => [r.slug, r.id]));
  const tpl = await supabase.from("workouts").insert({ user_id: user.id, name: s.name, is_template: true }).select("id").single();
  if (tpl.error) return fail("Nepavyko sukurti šablono.");
  let position = 0;
  for (const e of s.exercises) {
    const exerciseId = bySlug.get(e.slug);
    if (!exerciseId) continue;
    const we = await supabase
      .from("workout_exercises")
      .insert({ user_id: user.id, workout_id: tpl.data.id, exercise_id: exerciseId, position: position++, rest_seconds: e.restSeconds })
      .select("id")
      .single();
    if (we.error) continue;
    await supabase.from("workout_sets").insert(
      Array.from({ length: e.sets }, (_, i) => ({ user_id: user.id, workout_exercise_id: we.data.id, set_number: i + 1, weight_kg: null, reps: e.reps, target_reps: e.reps, completed: false })),
    );
  }
  refresh();
  return { status: "success", message: `Šablonas „${s.name}“ pridėtas – pritaikykite jį sau.`, data: { id: tpl.data.id as string } };
}
