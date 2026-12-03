import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { getExerciseLibrary } from "@/server/dal/workouts";
import { MUSCLE_GROUPS, MUSCLE_LABELS, exerciseMeta } from "@/lib/validation/workout";

export const metadata = { title: "Pratimų biblioteka" };

export default async function ExercisesPage() {
  const library = await getExerciseLibrary();
  const groups = MUSCLE_GROUPS.map((g) => ({ g, items: library.filter((e) => e.muscleGroup === g) })).filter((x) => x.items.length);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/workouts" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Treniruotės
      </Link>
      <PageHeader
        title="Pratimų biblioteka"
        description={`${library.length} pratimai. Savo pratimą galite sukurti treniruotės metu: Pridėti pratimą → Sukurti savo pratimą.`}
      />
      {groups.map(({ g, items }) => (
        <section key={g} aria-labelledby={`g-${g}`} className="space-y-2">
          <h2 id={`g-${g}`} className="text-sm font-medium text-muted-foreground">
            {MUSCLE_LABELS[g]}
          </h2>
          <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
            {items.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/workouts/exercises/${e.id}`}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{e.name}</span>
                    <span className="block text-xs text-muted-foreground">{exerciseMeta(e, false) || (e.isBodyweight ? "Kūno svoris" : "")}</span>
                  </span>
                  {e.isOwn ? <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Mano</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
