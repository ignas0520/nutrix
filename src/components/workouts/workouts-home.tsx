"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Dumbbell, History, Loader2, Play, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/auth/form-parts";
import { EmptyState } from "@/components/common/states";
import { formatNumber } from "@/i18n";
import type { WorkoutListItem } from "@/server/dal/workouts";
import { addSuggestedTemplate, createTemplate, startWorkout } from "@/server/actions/workouts";
import { SUGGESTED_TEMPLATES } from "@/lib/workout-suggestions";

const duration = (w: WorkoutListItem) =>
  w.startedAt && w.finishedAt ? Math.max(0, Math.round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60_000)) : null;

export function WorkoutsHome({ active, templates, history }: { active: WorkoutListItem | null; templates: WorkoutListItem[]; history: WorkoutListItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [newTpl, setNewTpl] = useState(false);

  const begin = (templateId?: string) =>
    start(async () => {
      const res = await startWorkout(templateId);
      if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
      router.push(`/workouts/${res.data!.id}`);
    });

  return (
    <div className="space-y-6">
      {active ? (
        <Link
          href={`/workouts/${active.id}`}
          className="flex items-center gap-4 rounded-3xl bg-primary p-5 text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <Dumbbell className="size-6 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-medium uppercase tracking-[0.14em] opacity-80">Vyksta dabar</span>
            <span className="block truncate font-semibold">{active.name}</span>
            <span className="block text-sm opacity-80">
              {active.exerciseNames.length} pratim. · {active.completedSets} atliktos serijos
            </span>
          </span>
          <span className="text-sm font-semibold">Tęsti →</span>
        </Link>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <Button size="lg" className="h-14" disabled={pending} onClick={() => begin()}>
            {pending ? <Loader2 className="animate-spin" /> : <Play />}
            Pradėti tuščią treniruotę
          </Button>
          <Button size="lg" variant="secondary" className="h-14" disabled={pending} onClick={() => setNewTpl(true)}>
            <Plus />
            Naujas šablonas
          </Button>
        </div>
      )}

      <section aria-labelledby="tpl" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="tpl" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <BookOpen className="size-4" aria-hidden />
            Šablonai
          </h2>
          <Link href="/workouts/exercises" className="text-sm text-primary underline-offset-4 hover:underline">
            Pratimų biblioteka
          </Link>
        </div>
        {templates.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            Šablonų dar nėra. Sukurkite naują arba išsaugokite atliktą treniruotę kaip šabloną.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {templates.map((t) => (
              <li key={t.id} className="flex min-w-0 items-center gap-2 rounded-2xl bg-card p-2 pl-4 ring-1 ring-foreground/[0.06]">
                <Link href={`/workouts/${t.id}`} className="min-w-0 flex-1 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  <span className="block truncate text-sm font-medium">{t.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.exerciseNames.join(", ") || "Tuščias"}</span>
                </Link>
                <Button size="sm" variant="secondary" disabled={pending || !!active || t.exerciseNames.length === 0} onClick={() => begin(t.id)} aria-label={`Pradėti: ${t.name}`}>
                  <Play />
                  Pradėti
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SuggestedTemplates existing={templates.map((t) => t.name)} />

      <section aria-labelledby="hist" className="space-y-3">
        <h2 id="hist" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <History className="size-4" aria-hidden />
          Istorija
        </h2>
        {history.length === 0 ? (
          <EmptyState icon={Dumbbell} title="Treniruočių dar nėra" body="Užbaigtos treniruotės, jų trukmė ir apimtis bus rodomos čia." />
        ) : (
          <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
            {history.map((w) => {
              const d = duration(w);
              return (
                <li key={w.id}>
                  <Link href={`/workouts/${w.id}`} className="block rounded-xl px-3 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium">{w.name}</span>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">{w.day}</span>
                    </span>
                    <span className="tabular block truncate text-xs text-muted-foreground">
                      {d !== null ? `${d} min · ` : ""}
                      {w.completedSets} ser. · {formatNumber(w.volumeKg)} kg · {w.exerciseNames.join(", ")}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <NewTemplateDialog open={newTpl} onClose={() => setNewTpl(false)} />
    </div>
  );
}

function NewTemplateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Naujas šablonas</DialogTitle>
          <DialogDescription>Pvz. „Viršutinė kūno dalis“ arba „Kojos“.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createTemplate(name);
              if (res.status === "error") return setError(res.message);
              router.push(`/workouts/${res.data!.id}`);
            });
          }}
        >
          <Field label="Pavadinimas" name="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} error={error} autoFocus />
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Sukurti
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Optional example templates, clearly marked as suggestions. Adding one creates the user's own editable copy. */
function SuggestedTemplates({ existing }: { existing: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const list = SUGGESTED_TEMPLATES.filter((s) => !existing.includes(s.name));
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="sugg" className="space-y-3">
      <div>
        <h2 id="sugg" className="text-sm font-medium text-muted-foreground">Pavyzdiniai šablonai</h2>
        <p className="text-xs text-muted-foreground">Nebūtina. Pridėtas šablonas taps jūsų – jį galėsite keisti ar ištrinti. Jūsų planas savaime nesikeičia.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-3">
        {list.map((s) => (
          <li key={s.id} className="flex flex-col gap-2 rounded-2xl border border-dashed border-border p-3">
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-medium">
                {s.name}
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-normal text-muted-foreground">Pasiūlymas</span>
              </span>
              <span className="block text-xs text-muted-foreground">
                {s.description} · {s.exercises.length} pratimai
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              className="mt-auto"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await addSuggestedTemplate(s.id);
                  if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                  toast.success(res.message ?? "Pridėta.");
                  router.push(`/workouts/${res.data!.id}`);
                })
              }
            >
              <Plus />
              Pridėti prie mano šablonų
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
