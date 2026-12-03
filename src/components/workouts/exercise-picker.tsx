"use client";

import { useMemo, useState, useTransition } from "react";
import { Loader2, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/auth/form-parts";
import { cn } from "@/lib/utils";
import { normalizeSearch } from "@/lib/food-search";
import {
  EXERCISE_TYPE_LABELS,
  EXERCISE_TYPES,
  MUSCLE_GROUPS,
  MUSCLE_LABELS,
  SELECTABLE_MUSCLE_GROUPS,
  exerciseMeta,
  exerciseSearchText,
  type ExerciseType,
  type MuscleGroup,
} from "@/lib/validation/workout";
import type { Exercise } from "@/server/dal/workouts";
import { createExercise } from "@/server/actions/workouts";

/** Choose an exercise from the library (built-in + own) or create a custom one. */
export function ExercisePicker({
  open,
  onClose,
  library,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  library: Exercise[];
  onPick: (exerciseId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MuscleGroup | "all">("all");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    // Every word must match (any order): "spaudimas hanteliai", "lat pulldown", "kabelis".
    const tokens = normalizeSearch(query).split(" ").filter(Boolean);
    return library.filter((e) => {
      if (group !== "all" && e.muscleGroup !== group) return false;
      if (!tokens.length) return true;
      const text = normalizeSearch(exerciseSearchText(e));
      return tokens.every((t) => text.includes(t));
    });
  }, [library, query, group]);

  const groups = MUSCLE_GROUPS.filter((g) => library.some((e) => e.muscleGroup === g));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setCreating(false);
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[85dvh] max-w-[calc(100%-2rem)] flex-col rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{creating ? "Naujas pratimas" : "Pridėti pratimą"}</DialogTitle>
          <DialogDescription>{creating ? "Bus matomas tik jums." : "Pasirinkite iš sąrašo arba sukurkite savo."}</DialogDescription>
        </DialogHeader>
        {creating ? (
          <CreateExerciseForm
            initialName={query}
            onCreated={(id) => {
              setCreating(false);
              onPick(id);
            }}
          />
        ) : (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input type="search" aria-label="Ieškoti pratimo" placeholder="Ieškoti, pvz. spaudimas" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-10" autoFocus />
            </div>
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
              {(["all", ...groups] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={group === g}
                  onClick={() => setGroup(g)}
                  className={cn(
                    "h-8 shrink-0 rounded-full px-3 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    group === g ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {g === "all" ? "Visi" : MUSCLE_LABELS[g]}
                </button>
              ))}
            </div>
            <ul className="-mx-2 min-h-0 flex-1 divide-y divide-border overflow-y-auto">
              {filtered.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => onPick(e.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{e.name}</span>
                      <span className="block text-xs text-muted-foreground">{exerciseMeta(e)}</span>
                    </span>
                    {e.isOwn ? <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Mano</span> : null}
                  </button>
                </li>
              ))}
              {filtered.length === 0 ? <li className="py-6 text-center text-sm text-muted-foreground">Nerasta.</li> : null}
            </ul>
            <Button variant="secondary" onClick={() => setCreating(true)}>
              <Plus />
              Sukurti savo pratimą
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CreateExerciseForm({ initialName, onCreated }: { initialName: string; onCreated: (id: string) => void }) {
  const [name, setName] = useState(initialName);
  const [group, setGroup] = useState<MuscleGroup | null>(null);
  const [equipment, setEquipment] = useState("");
  const [type, setType] = useState<ExerciseType | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="space-y-4 overflow-y-auto"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createExercise({ name, muscleGroup: group ?? undefined, equipment, exerciseType: type ?? undefined });
          if (res.status === "error") {
            setErrors(res.fieldErrors ?? {});
            if (!res.fieldErrors) toast.error(res.message ?? "Nepavyko.");
            return;
          }
          toast.success(res.message ?? "Sukurta.");
          onCreated(res.data!.id);
        });
      }}
    >
      <Field label="Pavadinimas" name="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoFocus />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Raumenų grupė</legend>
        <div className="grid grid-cols-3 gap-1.5">
          {SELECTABLE_MUSCLE_GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={cn(
                "h-10 rounded-xl bg-muted text-xs font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                group === g && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {MUSCLE_LABELS[g]}
            </button>
          ))}
        </div>
        {errors.muscleGroup ? <p className="text-sm text-destructive">{errors.muscleGroup}</p> : null}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Pratimo tipas</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {EXERCISE_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={cn(
                "h-10 rounded-xl bg-muted text-xs font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                type === t && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {EXERCISE_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        {errors.exerciseType ? <p className="text-sm text-destructive">{errors.exerciseType}</p> : null}
      </fieldset>
      <Field label="Įranga" name="equipment" placeholder="Neprivaloma, pvz. hanteliai" maxLength={60} value={equipment} onChange={(e) => setEquipment(e.target.value)} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Sukurti ir pridėti
      </Button>
    </form>
  );
}
