"use client";

import { useState } from "react";
import { Check, Settings2, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WeeklyGoalsSummary } from "@/lib/goals";
import { GoalsDialog } from "./goals-dialog";

/** This week's optional goals. Shows progress only — nothing is "failed". */
export function WeeklyGoalsPanel({ weekly }: { weekly: WeeklyGoalsSummary }) {
  const [edit, setEdit] = useState(false);
  const { progress, kept } = weekly.week;
  const done = progress.filter((p) => p.done).length;
  const need = Math.ceil(progress.length / 2);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-medium">
          <Target className="size-4 text-primary" aria-hidden />
          Savaitės tikslai
        </h3>
        <button
          type="button"
          onClick={() => setEdit(true)}
          className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Settings2 className="size-3.5" aria-hidden />
          {weekly.enabled ? "Keisti" : "Įjungti"}
        </button>
      </div>

      {!weekly.enabled || progress.length === 0 ? (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">
          {weekly.enabled ? "Neįjungtas nė vienas tikslas." : "Savaitės tikslai išjungti."} Galite pasirinkti treniruočių, žingsnių, savijautos ar maisto įrašų tikslą.
        </p>
      ) : (
        <>
          <ul className="space-y-2">
            {progress.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", p.done ? "bg-primary text-primary-foreground" : "bg-muted")}>
                  {p.done ? <Check className="size-3.5" aria-hidden /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate">{p.label}</span>
                    <span className="tabular shrink-0 text-xs text-muted-foreground">
                      {p.current}/{p.target}
                    </span>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(p.current / p.target) * 100}%` }} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            {kept ? "Ši savaitė jau pavyko – viskas, kas toliau, yra premija." : `Pavykusiai savaitei užtenka ${need} iš ${progress.length} (dabar ${done}).`}
          </p>
        </>
      )}
      <GoalsDialog open={edit} onClose={() => setEdit(false)} goals={weekly.goals} />
    </div>
  );
}
