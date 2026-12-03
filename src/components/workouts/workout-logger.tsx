"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Bookmark, Check, Copy, Loader2, MoreHorizontal, Play, Plus, Trash2, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/auth/form-parts";
import { EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { compareSessions, formatClock, recordFromSet, type ProgressStatus } from "@/lib/calc/workout";
import { MUSCLE_LABELS } from "@/lib/validation/workout";
import type { Exercise, WorkoutDetail, WorkoutExercise, WorkoutSet } from "@/server/dal/workouts";
import type { ActionResult } from "@/server/actions/nutrition";
import {
  addExercise,
  addSet,
  deleteSet,
  deleteWorkout,
  duplicateTemplate,
  finishWorkout,
  moveExercise,
  removeExercise,
  renameWorkout,
  saveAsTemplate,
  startWorkout,
  updateExerciseMeta,
  updateSet,
} from "@/server/actions/workouts";
import { ExercisePicker } from "./exercise-picker";
import { RestTimer } from "./rest-timer";
import { confirmDialog } from "@/components/common/confirm-dialog";

const fmtKg = (n: number | null) => (n === null ? "" : formatNumber(n, { maximumFractionDigits: 2 }));

function useAction() {
  const [pending, start] = useTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, onSuccess?: (r: ActionResult<T>) => void) =>
    start(async () => {
      const res = await fn();
      if (res.status === "error") toast.error(res.message ?? "Nepavyko.");
      else {
        if (res.message) toast.success(res.message);
        onSuccess?.(res);
      }
    });
  return { pending, run };
}

type Mode = "active" | "finished" | "template";

/** Rest end time; only ever called from event handlers. */
const restEndsAt = (seconds: number) => Date.now() + seconds * 1000;

export function WorkoutLogger({
  workout,
  library,
  previewTimerEndsAt,
}: {
  workout: WorkoutDetail;
  library: Exercise[];
  /** Dev preview only: show the rest timer running. */
  previewTimerEndsAt?: number;
}) {
  const router = useRouter();
  const mode: Mode = workout.isTemplate ? "template" : workout.finishedAt ? "finished" : "active";
  const [picker, setPicker] = useState(false);
  const [timer, setTimer] = useState<{ endAt: number; total: number; next?: string } | null>(
    previewTimerEndsAt ? { endAt: previewTimerEndsAt, total: 90, next: "2 serija · 80 kg × 8" } : null,
  );
  const [saveTpl, setSaveTpl] = useState(false);
  const { pending, run } = useAction();

  const startRest = (seconds: number, next?: string) => {
    if (mode !== "active" || seconds <= 0) return;
    setTimer({ endAt: restEndsAt(seconds), total: seconds, next });
  };

  return (
    <div className="space-y-5 pb-24">
      <header className="space-y-3">
        <div className="flex items-center gap-2">
          <Link
            href="/workouts"
            aria-label="Grįžti į treniruotes"
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-card ring-1 ring-foreground/[0.06] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
          <NameInput workoutId={workout.id} name={workout.name} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Daugiau veiksmų" disabled={pending}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {mode !== "template" ? (
                <DropdownMenuItem disabled={workout.exercises.length === 0} onSelect={() => setSaveTpl(true)}>
                  <Bookmark />
                  Išsaugoti kaip šabloną
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => run(() => duplicateTemplate(workout.id), (r) => router.push(`/workouts/${r.data!.id}`))}>
                  <Copy />
                  Kopijuoti šabloną
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                variant="destructive"
                onSelect={async () => {
                  const what = mode === "template" ? "šabloną" : mode === "active" ? "šią treniruotę (neišsaugoti)" : "šią treniruotę";
                  if (!(await confirmDialog({ title: `Ištrinti ${what}?`, body: "To atšaukti nebus galima.", confirmLabel: mode === "active" ? "Atmesti" : "Ištrinti", destructive: true }))) return;
                  run(() => deleteWorkout(workout.id), () => router.push("/workouts"));
                }}
              >
                <Trash2 />
                {mode === "active" ? "Atmesti treniruotę" : "Ištrinti"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {mode === "template" ? <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs">Šablonas</span> : null}
          {mode === "active" && workout.startedAt ? <Elapsed since={workout.startedAt} /> : null}
          {workout.day && mode !== "template" ? <span className="tabular">{workout.day}</span> : null}
        </div>
      </header>

      {workout.summary ? <SummaryCard workout={workout} /> : null}

      {workout.exercises.length === 0 ? (
        <EmptyState
          icon={Plus}
          title={mode === "template" ? "Šablonas tuščias" : "Pridėkite pirmą pratimą"}
          body="Pasirinkite pratimą iš bibliotekos arba sukurkite savo."
        />
      ) : (
        workout.exercises.map((we, i) => (
          <ExerciseCard
            key={we.id}
            we={we}
            isFirst={i === 0}
            isLast={i === workout.exercises.length - 1}
            workoutId={workout.id}
            mode={mode}
            summary={workout.summary?.exercises.find((e) => e.exerciseId === we.exercise.id)?.progress ?? null}
            onSetCompleted={(next) => startRest(we.restSeconds ?? 90, next)}
          />
        ))
      )}

      <Button variant="secondary" size="lg" className="w-full" onClick={() => setPicker(true)} disabled={pending}>
        <Plus />
        Pridėti pratimą
      </Button>

      {mode === "active" ? (
        <Button
          size="lg"
          className="w-full"
          disabled={pending}
          onClick={async () => {
            const undone = workout.exercises.flatMap((e) => e.sets).filter((s) => !s.completed).length;
            if (undone > 0 && !(await confirmDialog({ title: "Užbaigti treniruotę?", body: `${undone} serij(-os) nepažymėtos kaip atliktos ir nebus įskaičiuotos.`, confirmLabel: "Užbaigti", cancelLabel: "Grįžti" }))) return;
            run(() => finishWorkout(workout.id), () => setTimer(null));
          }}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Check />}
          Užbaigti treniruotę
        </Button>
      ) : mode === "template" ? (
        <Button
          size="lg"
          className="w-full"
          disabled={pending || workout.exercises.length === 0}
          onClick={() => run(() => startWorkout(workout.id), (r) => router.push(`/workouts/${r.data!.id}`))}
        >
          <Play />
          Pradėti pagal šį šabloną
        </Button>
      ) : null}

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        library={library}
        onPick={(exerciseId) => {
          setPicker(false);
          run(() => addExercise(workout.id, exerciseId));
        }}
      />
      <SaveTemplateDialog open={saveTpl} onClose={() => setSaveTpl(false)} workoutId={workout.id} defaultName={workout.name} />
      {timer ? <RestTimer endAt={timer.endAt} total={timer.total} next={timer.next} onChange={(endAt, total) => setTimer({ ...timer, endAt, total })} onClose={() => setTimer(null)} /> : null}
    </div>
  );
}

function NameInput({ workoutId, name }: { workoutId: string; name: string }) {
  const { run } = useAction();
  return (
    <input
      key={name}
      aria-label="Treniruotės pavadinimas"
      defaultValue={name}
      maxLength={120}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== name) run(() => renameWorkout(workoutId, v));
        else e.target.value = name;
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-xl font-semibold tracking-tight outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  const h = Math.floor(s / 3600);
  return (
    <span className="tabular" aria-label="Treniruotės trukmė">
      ⏱ {h > 0 ? `${h}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}` : formatClock(s)}
    </span>
  );
}

function ProgressBadge({ p }: { p: ProgressStatus }) {
  if (p.status === "improved") {
    const why = p.by === "weight" ? "didesnis svoris" : p.by === "reps" ? "daugiau kartojimų" : "didesnis 1RM įvertis";
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
        <TrendingUp className="size-3" aria-hidden />
        Progresas: {why}
      </span>
    );
  }
  if (p.status === "regressed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
        <TrendingDown className="size-3" aria-hidden />
        Mažiau nei praeitą kartą
      </span>
    );
  }
  if (p.status === "same") return <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Kaip praeitą kartą</span>;
  return null;
}

const REST_OPTIONS = [0, 60, 90, 120, 180, 240];

function ExerciseCard({
  we,
  workoutId,
  mode,
  summary,
  onSetCompleted,
  isFirst,
  isLast,
}: {
  isFirst: boolean;
  isLast: boolean;
  we: WorkoutExercise;
  workoutId: string;
  mode: Mode;
  summary: ProgressStatus | null;
  onSetCompleted: (next?: string) => void;
}) {
  const { pending, run } = useAction();
  /** After a set is ticked: celebrate a new record, then start rest with the next set's plan. */
  const handleCompleted = (setId: string, values: { weightKg: number; reps: number }) => {
    const doneBefore = we.sets.filter((s) => s.completed && s.id !== setId).map((s) => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, completed: true }));
    const rec = recordFromSet(we.records, doneBefore, values);
    if (rec) {
      navigator.vibrate?.([40, 60, 40]);
      toast.success(rec.text, { description: we.exercise.name, icon: <Trophy className="size-4 text-primary" /> });
    } else navigator.vibrate?.(20);
    const idx = we.sets.findIndex((s) => s.id === setId);
    const nextSet = we.sets.slice(idx + 1).find((s) => !s.completed);
    const nextPrev = nextSet ? we.previousSets[we.sets.indexOf(nextSet)] : undefined;
    const w = nextSet?.weightKg ?? nextPrev?.weightKg ?? null;
    const r = nextSet?.reps ?? nextSet?.targetReps ?? nextPrev?.reps ?? null;
    onSetCompleted(nextSet ? `${nextSet.setNumber} serija${r ? ` · ${w ? `${fmtKg(w)} kg × ` : "× "}${r}` : ""}` : undefined);
  };
  // Mid-workout, compare only as many of last time's sets as are done now —
  // 2 of 3 sets vs all 3 from last time would always look like regression.
  const doneNow = we.sets.filter((s) => s.completed);
  const live =
    mode === "active" && we.previousSets.length && doneNow.length
      ? compareSessions(
          we.previousSets.slice(0, doneNow.length).map((s) => ({ ...s, completed: true })),
          doneNow.map((s) => ({ weightKg: s.weightKg ?? 0, reps: s.reps ?? 0, completed: true })),
        )
      : null;
  const progress = summary ?? live;
  const showDone = mode !== "template";

  return (
    <section aria-labelledby={`ex-${we.id}`} className="space-y-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id={`ex-${we.id}`} className="font-semibold">
            <Link href={`/workouts/exercises/${we.exercise.id}`} className="outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
              {we.exercise.name}
            </Link>
          </h2>
          <p className="text-xs text-muted-foreground">
            {MUSCLE_LABELS[we.exercise.muscleGroup] ?? we.exercise.muscleGroup}
            {we.previous ? (
              <>
                {" · "}Ankstesnis: <span className="tabular text-foreground">{we.previous}</span>
              </>
            ) : (
              " · Pirmą kartą"
            )}
          </p>
          {we.records.heaviestKg !== null ? (
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <Trophy className="size-3" aria-hidden />
              Rekordas: {fmtKg(we.records.heaviestKg)} kg × {we.records.mostRepsAtHeaviest}
              {we.records.bestE1RM ? ` · 1RM įvertis ${fmtKg(we.records.bestE1RM)} kg` : ""}
            </p>
          ) : null}
          {progress ? <ProgressBadge p={progress} /> : null}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`${we.exercise.name}: veiksmai`} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={isFirst} onSelect={() => run(() => moveExercise(we.id, workoutId, "up"))}>
              <ArrowUp />
              Perkelti aukštyn
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isLast} onSelect={() => run(() => moveExercise(we.id, workoutId, "down"))}>
              <ArrowDown />
              Perkelti žemyn
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => run(() => removeExercise(we.id, workoutId))}>
              <Trash2 />
              Pašalinti pratimą
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div role="table" aria-label={`${we.exercise.name} serijos`} className="space-y-1.5">
        <div role="row" className="grid grid-cols-[1.5rem_3.5rem_1fr_1fr_3rem_2.75rem] items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
          <span role="columnheader">#</span>
          <span role="columnheader">Ankst.</span>
          <span role="columnheader">kg</span>
          <span role="columnheader">Kart.</span>
          <span role="columnheader" title="Kiek kartojimų dar būtumėte galėję atlikti">RIR</span>
          <span role="columnheader" className="text-center">{showDone ? "✓" : ""}</span>
        </div>
        {we.sets.map((s, i) => (
          <SetRow
            key={s.id}
            set={s}
            index={i}
            prev={we.previousSets[i] ?? null}
            workoutId={workoutId}
            showDone={showDone}
            bodyweight={we.exercise.isBodyweight}
            onCompleted={(values) => handleCompleted(s.id, values)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => addSet(we.id, workoutId))}>
          <Plus />
          Serija
        </Button>
        {mode === "active" ? (
          <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            Poilsis
            <select
              defaultValue={we.restSeconds ?? 90}
              onChange={(e) => run(() => updateExerciseMeta(we.id, workoutId, { restSeconds: Number(e.target.value) }))}
              className="h-8 rounded-lg bg-muted px-2 text-xs text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {REST_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r === 0 ? "Be laikmačio" : formatClock(r)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <textarea
        key={we.notes ?? ""}
        aria-label={`${we.exercise.name}: pastabos`}
        placeholder="Pastabos (pvz. technika, nustatymai)"
        defaultValue={we.notes ?? ""}
        maxLength={1000}
        rows={1}
        onBlur={(e) => {
          if ((e.target.value.trim() || null) !== (we.notes ?? null)) run(() => updateExerciseMeta(we.id, workoutId, { notes: e.target.value }));
        }}
        className="w-full resize-none rounded-xl bg-muted px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      />
    </section>
  );
}

function NumberCell({
  value,
  label,
  decimal,
  placeholder,
  onCommit,
}: {
  value: number | null;
  label: string;
  decimal?: boolean;
  placeholder?: string;
  onCommit: (raw: string) => void;
}) {
  const shown = value === null ? "" : decimal ? fmtKg(value) : String(value);
  return (
    <input
      key={shown}
      aria-label={label}
      inputMode={decimal ? "decimal" : "numeric"}
      defaultValue={shown}
      placeholder={placeholder}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        if (e.target.value.trim() !== shown) onCommit(e.target.value);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="tabular h-10 w-full min-w-0 rounded-lg bg-muted px-2 text-center text-sm outline-none placeholder:text-muted-foreground/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}

function SetRow({
  set,
  index,
  prev,
  workoutId,
  showDone,
  bodyweight,
  onCompleted,
}: {
  set: WorkoutSet;
  index: number;
  prev: { weightKg: number; reps: number } | null;
  workoutId: string;
  showDone: boolean;
  bodyweight: boolean;
  onCompleted: (values: { weightKg: number; reps: number }) => void;
}) {
  const [completed, setCompleted] = useOptimistic(set.completed);
  const [, start] = useTransition();
  const commit = (patch: Record<string, unknown>) =>
    start(async () => {
      const res = await updateSet({ setId: set.id, ...patch }, workoutId);
      if (res.status === "error") toast.error(res.message ?? "Nepavyko.");
    });
  const n = set.setNumber;

  return (
    <div role="row" className={cn("grid grid-cols-[1.5rem_3.5rem_1fr_1fr_3rem_2.75rem] items-center gap-1.5 rounded-xl px-1 py-0.5 transition-colors", completed && "bg-primary/10")}>
      <span role="cell" className="flex justify-center">
        <SetMenu setId={set.id} workoutId={workoutId} label={index + 1} />
      </span>
      <span role="cell" className="tabular truncate text-[11px] text-muted-foreground">
        {prev ? (prev.weightKg ? `${fmtKg(prev.weightKg)}×${prev.reps}` : `×${prev.reps}`) : "—"}
      </span>
      <span role="cell">
        <NumberCell value={set.weightKg} label={`${n} serija: svoris kg`} decimal placeholder={bodyweight ? "KS" : (prev ? fmtKg(prev.weightKg) : "")} onCommit={(raw) => commit({ weightKg: raw })} />
      </span>
      <span role="cell">
        <NumberCell value={set.reps} label={`${n} serija: kartojimai`} placeholder={set.targetReps ? String(set.targetReps) : prev ? String(prev.reps) : ""} onCommit={(raw) => commit({ reps: raw })} />
      </span>
      <span role="cell">
        <NumberCell value={set.rir} label={`${n} serija: RIR`} placeholder="–" onCommit={(raw) => commit({ rir: raw })} />
      </span>
      <span role="cell" className="flex justify-center">
        {showDone ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={completed}
            aria-label={`${n} serija atlikta`}
            onClick={() => {
              const next = !completed;
              // One tap: empty cells take the shown plan (target / last time), like the grey hints.
              const reps = set.reps && set.reps > 0 ? set.reps : (set.targetReps ?? prev?.reps ?? null);
              const weight = set.weightKg ?? (bodyweight ? null : (prev?.weightKg ?? null));
              if (next && !(reps && reps > 0)) {
                toast.error("Įveskite kartojimų skaičių.");
                return;
              }
              const patch: Record<string, unknown> = { completed: next };
              if (next && set.reps !== reps) patch.reps = reps;
              if (next && set.weightKg === null && weight !== null) patch.weightKg = weight;
              start(async () => {
                setCompleted(next);
                const res = await updateSet({ setId: set.id, ...patch }, workoutId);
                if (res.status === "error") toast.error(res.message ?? "Nepavyko.");
                else if (next) onCompleted({ weightKg: weight ?? 0, reps: reps! });
              });
            }}
            className={cn(
              "grid size-10 place-items-center rounded-lg outline-none transition-[background-color,transform] active:scale-90 focus-visible:ring-3 focus-visible:ring-ring/50",
              completed ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent",
            )}
          >
            <Check className="size-4" aria-hidden />
          </button>
        ) : null}
      </span>
    </div>
  );
}

/** Set number doubles as a small menu (delete), keeping rows compact on phones. */
function SetMenu({ setId, workoutId, label }: { setId: string; workoutId: string; label: number }) {
  const { pending, run } = useAction();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`${label} serija: veiksmai`}
          disabled={pending}
          className="tabular grid size-7 place-items-center rounded-md text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {pending ? <Loader2 className="size-3 animate-spin" /> : label}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem variant="destructive" onSelect={() => run(() => deleteSet(setId, workoutId))}>
          <Trash2 />
          Ištrinti seriją
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SummaryCard({ workout }: { workout: WorkoutDetail }) {
  const s = workout.summary!;
  return (
    <section aria-labelledby="summary" className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-primary/30">
      <h2 id="summary" className="flex items-center gap-2 font-semibold">
        <Trophy className="size-4 text-primary" aria-hidden />
        Treniruotės santrauka
      </h2>
      {s.recordCount > 0 ? (
        <p className="flex items-center gap-3 rounded-2xl bg-primary/12 p-3 text-sm font-medium ring-1 ring-primary/30">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Trophy className="size-4" aria-hidden />
          </span>
          {s.recordCount === 1 ? "Naujas asmeninis rekordas!" : `Nauji asmeniniai rekordai: ${s.recordCount}`}
        </p>
      ) : s.completedSets > 0 ? (
        <p className="text-sm text-muted-foreground">Treniruotė įrašyta. Nuoseklumas svarbiau už rekordus.</p>
      ) : null}
      <dl className="tabular grid grid-cols-3 gap-2 text-center">
        {[
          ["Trukmė", s.durationMin === null ? "—" : `${s.durationMin} min`],
          ["Serijos", String(s.completedSets)],
          ["Apimtis", `${formatNumber(s.totalVolumeKg)} kg`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-muted p-3">
            <dt className="text-[11px] text-muted-foreground">{k}</dt>
            <dd className="mt-0.5 text-sm font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <ul className="space-y-2 text-sm">
        {s.exercises.map((e) => {
          const ex = workout.exercises.find((w) => w.exercise.id === e.exerciseId);
          const rec = e.records.heaviest || e.records.e1rm || e.records.repsAtHeaviest;
          return (
            <li key={e.exerciseId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span className="font-medium">{ex?.exercise.name}</span>
              <span className="tabular text-muted-foreground">
                {e.previous ? `${e.previous} → ` : ""}
                <span className="text-foreground">{e.current}</span>
                {rec ? <span className="ml-1.5 text-primary">· naujas rekordas</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">Apimtis = svoris × kartojimai atliktose serijose. Planas nekeičiamas automatiškai – sprendžiate jūs.</p>
    </section>
  );
}

function SaveTemplateDialog({ open, onClose, workoutId, defaultName }: { open: boolean; onClose: () => void; workoutId: string; defaultName: string }) {
  const [name, setName] = useState(defaultName);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Išsaugoti kaip šabloną</DialogTitle>
          <DialogDescription>Pratimai, serijos, svoriai ir kartojimai bus nukopijuoti.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => saveAsTemplate(workoutId, name), onClose);
          }}
        >
          <Field label="Šablono pavadinimas" name="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
