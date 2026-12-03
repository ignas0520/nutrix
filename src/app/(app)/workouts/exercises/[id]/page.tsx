import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trophy } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState } from "@/components/common/states";
import { DeleteExerciseButton } from "@/components/workouts/delete-exercise-button";
import { getExerciseHistory } from "@/server/dal/workouts";
import { uuid } from "@/lib/validation/nutrition";
import { EXERCISE_TYPE_LABELS, exerciseMeta } from "@/lib/validation/workout";
import { formatNumber } from "@/i18n";

export const metadata = { title: "Pratimas" };

const kg = (n: number) => formatNumber(n, { maximumFractionDigits: 2 });

export default async function ExercisePage({ params }: PageProps<"/workouts/exercises/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const h = await getExerciseHistory(id);
  if (!h) notFound();
  const r = h.records;
  const stats: Array<[string, string]> = [
    ["Didžiausias svoris", r.heaviestKg !== null ? `${kg(r.heaviestKg)} kg` : "—"],
    ["Kartojimai su juo", r.mostRepsAtHeaviest !== null ? String(r.mostRepsAtHeaviest) : "—"],
    ["1RM įvertis", r.bestE1RM !== null ? `${kg(r.bestE1RM)} kg` : "—"],
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/workouts/exercises" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Pratimų biblioteka
      </Link>
      <PageHeader
        title={h.exercise.name}
        description={[exerciseMeta(h.exercise), h.exercise.exerciseType ? EXERCISE_TYPE_LABELS[h.exercise.exerciseType] : null].filter(Boolean).join(" · ")}
        actions={h.exercise.isOwn ? <DeleteExerciseButton exerciseId={h.exercise.id} /> : null}
      />
      {h.exercise.instructions || h.exercise.notes ? (
        <section aria-labelledby="how" className="space-y-2 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
          <h2 id="how" className="text-sm font-medium text-muted-foreground">
            Kaip atlikti
          </h2>
          {h.exercise.instructions ? <p className="text-sm leading-relaxed">{h.exercise.instructions}</p> : null}
          {h.exercise.notes ? <p className="text-xs text-muted-foreground">{h.exercise.notes}</p> : null}
        </section>
      ) : null}
      <section aria-labelledby="pr" className="space-y-3">
        <h2 id="pr" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Trophy className="size-4" aria-hidden />
          Asmeniniai rekordai
        </h2>
        <dl className="tabular grid grid-cols-3 gap-2 text-center">
          {stats.map(([k, v]) => (
            <div key={k} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/[0.06]">
              <dt className="text-[11px] leading-tight text-muted-foreground">{k}</dt>
              <dd className="mt-1 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted-foreground">
          1RM įvertis apskaičiuotas Epley formule iš serijų iki 12 kartojimų. Tai apytikslis skaičius, ne bandymas.
        </p>
      </section>
      <section aria-labelledby="hist" className="space-y-3">
        <h2 id="hist" className="text-sm font-medium text-muted-foreground">
          Istorija
        </h2>
        {h.sessions.length === 0 ? (
          <EmptyState title="Šio pratimo dar neatlikote" body="Užbaigtų treniruočių rezultatai bus rodomi čia." />
        ) : (
          <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
            {h.sessions.map((s) => (
              <li key={s.workoutId}>
                <Link
                  href={`/workouts/${s.workoutId}`}
                  className="flex items-baseline justify-between gap-3 rounded-xl px-3 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="tabular text-sm">{s.performance}</span>
                  <span className="tabular shrink-0 text-xs text-muted-foreground">
                    {s.date} · {formatNumber(s.volumeKg)} kg
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
