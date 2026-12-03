import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { WorkoutLogger } from "@/components/workouts/workout-logger";
import { WorkoutsHome } from "@/components/workouts/workouts-home";
import { personalRecords, summarizeWorkout } from "@/lib/calc/workout";
import { toVilniusDate } from "@/lib/date";
import type { Exercise, WorkoutDetail, WorkoutExercise, WorkoutSet } from "@/server/dal/workouts";

export const metadata = { title: "Treniruočių peržiūra" };

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const bench: Exercise = { id: id(1), name: "Spaudimas gulint", nameEn: "Bench press", muscleGroup: "chest", equipment: "barbell", exerciseType: "free_weight", isBodyweight: false, instructions: null, notes: null, isOwn: false };
const row: Exercise = { id: id(2), name: "Štangos trauka pasilenkus", nameEn: "Barbell row", muscleGroup: "back", equipment: "barbell", exerciseType: "free_weight", isBodyweight: false, instructions: null, notes: null, isOwn: false };
const pullup: Exercise = { id: id(3), name: "Prisitraukimai", nameEn: "Pull-up", muscleGroup: "back", equipment: "bodyweight", exerciseType: "bodyweight", isBodyweight: true, instructions: null, notes: null, isOwn: false };

const set = (n: number, w: number | null, r: number | null, done: boolean): WorkoutSet => ({
  id: id(100 + n), setNumber: n, weightKg: w, reps: r, targetReps: null, rir: done ? 2 : null, rpe: null, completed: done,
});

/** Dev-only layout check with SAMPLE data. Actions need a session and will not save here. */
export default async function WorkoutsPreview({ searchParams }: PageProps<"/design/workouts">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state, timerEnd } = await searchParams;
  const finished = state === "finished";
  const today = toVilniusDate();

  const exercises: WorkoutExercise[] = [
    {
      id: id(11), exercise: bench, position: 0, restSeconds: 120, notes: null,
      sets: [set(1, 50, 7, true), set(2, 50, 6, true), set(3, 50, finished ? 6 : null, finished)],
      previous: "50 kg × 6/6/5", previousSets: [{ weightKg: 50, reps: 6 }, { weightKg: 50, reps: 6 }, { weightKg: 50, reps: 5 }],
      records: personalRecords([{ weightKg: 50, reps: 6, completed: true }, { weightKg: 52.5, reps: 3, completed: true }]),
    },
    {
      id: id(12), exercise: row, position: 1, restSeconds: 90, notes: "Nugara tiesi",
      sets: [set(4, 40, finished ? 10 : null, finished), set(5, 40, finished ? 10 : null, finished)],
      previous: null, previousSets: [], records: personalRecords([]),
    },
    {
      id: id(13), exercise: pullup, position: 2, restSeconds: 90, notes: null,
      sets: [set(6, 0, finished ? 8 : null, finished)],
      previous: "Kūno svoris × 7", previousSets: [{ weightKg: 0, reps: 7 }], records: personalRecords([{ weightKg: 0, reps: 7, completed: true }]),
    },
  ];
  // Fixed sample times (the "active" timer will count from 10:00 today).
  const startedAt = `${today}T08:00:00.000Z`;
  const finishedAt = `${today}T09:04:00.000Z`;
  const workout: WorkoutDetail = {
    id: id(99), name: "Viršutinė kūno dalis", isTemplate: false, templateId: null, day: today,
    startedAt, finishedAt: finished ? finishedAt : null, notes: null, exercises,
    summary: finished
      ? summarizeWorkout({
          exercises: exercises.map((e) => ({ exerciseId: e.exercise.id, sets: e.sets.map((s) => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, completed: s.completed })) })),
          previousByExercise: new Map(exercises.map((e) => [e.exercise.id, e.previousSets.map((p) => ({ ...p, completed: true }))])),
          historyByExercise: new Map(exercises.map((e) => [e.exercise.id, e.previousSets.map((p) => ({ ...p, completed: true }))])),
          startedAt,
          finishedAt,
        })
      : null,
  };

  return (
    <AppShell>
      {state === "home" ? (
        <div className="mx-auto max-w-3xl space-y-6">
          <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Treniruotės" />
          <WorkoutsHome
            active={null}
            templates={[{ id: id(50), name: "Viršutinė kūno dalis", day: null, startedAt: null, finishedAt: null, exerciseNames: [bench.name, row.name, pullup.name], completedSets: 0, volumeKg: 0 }]}
            history={[{ id: id(51), name: "Kojos", day: today, startedAt, finishedAt, exerciseNames: ["Pritūpimai su štanga", "Kojų spaudimas"], completedSets: 8, volumeKg: 6420 }]}
          />
        </div>
      ) : (
        <div className="mx-auto max-w-2xl">
          <WorkoutLogger
            workout={workout}
            library={[bench, row, pullup]}
            previewTimerEndsAt={typeof timerEnd === "string" && /^\d+$/.test(timerEnd) ? Number(timerEnd) : undefined}
          />
        </div>
      )}
    </AppShell>
  );
}
