"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Footprints, Loader2, Pencil, Plus, School, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/auth/form-parts";
import { DataBadge, EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { ACTIVITY_TYPES } from "@/lib/calc/activity";
import { ACTIVITY_LABELS, INTENSITY_OPTIONS, ON_FOOT_TYPES } from "@/lib/validation/activity";
import type { ActivityDay, ActivityEntry } from "@/server/dal/activity";
import type { ActionResult } from "@/server/actions/nutrition";
import { deleteActivity, deleteStepsForDate, saveActivity, setStepsForDate } from "@/server/actions/activity";
import { StepsChart } from "./steps-chart";

const INTENSITY_LABEL = { light: "lengvas", moderate: "vidutinis", vigorous: "intensyvus" } as const;

function useAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>, onSuccess?: () => void, onFieldErrors?: (e: Record<string, string>) => void) =>
    start(async () => {
      const res = await fn();
      if (res.status === "success") {
        toast.success(res.message ?? "Išsaugota.");
        onSuccess?.();
      } else if (res.fieldErrors && onFieldErrors) {
        onFieldErrors(res.fieldErrors);
      } else {
        toast.error(res.message ?? "Nepavyko.");
      }
    });
  return { pending, run };
}

export function ActivityView({ day, today }: { day: ActivityDay; today: string }) {
  const [editing, setEditing] = useState<Partial<ActivityEntry> | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [peDismissed, setPeDismissed] = useState(false);
  const isToday = day.date === today;
  const hasPe = day.activities.some((a) => a.type === "pe_class");
  const showPe = !hasPe && !peDismissed && (day.age === null || day.age < 20);

  return (
    <div className="space-y-5">
      {showPe ? (
        <div className="flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
              <School className="size-5" aria-hidden />
            </span>
            <p className="font-medium">{isToday ? "Ar šiandien buvo kūno kultūros pamoka?" : "Ar tą dieną buvo kūno kultūros pamoka?"}</p>
          </div>
          <div className="flex gap-2">
            <Button
              size="lg"
              className="flex-1 sm:flex-none"
              onClick={() => setEditing({ type: "pe_class", durationMin: 45, intensity: "moderate", stepsIncluded: null })}
            >
              Taip
            </Button>
            <Button size="lg" variant="secondary" className="flex-1 sm:flex-none" onClick={() => setPeDismissed(true)}>
              Ne
            </Button>
          </div>
        </div>
      ) : null}

      <StepsCard day={day} onEdit={() => setStepsOpen(true)} />

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Papildoma veikla</CardTitle>
            <CardDescription>Sportas, pamokos, pasivaikščiojimai.</CardDescription>
          </div>
          <Button variant="secondary" onClick={() => setEditing({})}>
            <Plus />
            Pridėti
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {day.activities.length === 0 ? (
            <EmptyState icon={Timer} title="Veiklos neįrašyta" body="Įrašykite treniruotes, kūno kultūrą, bėgimą ar kitą sportą." />
          ) : (
            <ul className="space-y-2">
              {day.activities.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setEditing(a)}
                    className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-xl bg-muted px-4 py-3 text-left text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="font-medium">{a.type === "other" ? a.customName : ACTIVITY_LABELS[a.type]}</span>
                    <span className="tabular text-muted-foreground">
                      {a.durationMin} min · {INTENSITY_LABEL[a.intensity]}
                    </span>
                    {a.notes ? <span className="w-full truncate text-xs text-muted-foreground">{a.notes}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {day.summary.warnings.some((w) => w.code === "possible_step_overlap") ? (
            <p className="flex gap-2 text-xs text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Prie kai kurių veiklų nenurodyta, ar jų žingsniai jau įskaičiuoti. Laikoma, kad įskaičiuoti – taip niekas nesuskaičiuojama du kartus.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <EnergyCard day={day} />

      <StepsDialog open={stepsOpen} onClose={() => setStepsOpen(false)} date={day.date} current={day.steps} />
      <ActivityDialog entry={editing} date={day.date} onClose={() => setEditing(null)} />
    </div>
  );
}

function StepsCard({ day, onEdit }: { day: ActivityDay; onEdit: () => void }) {
  const s = day.summary;
  const diff = day.steps === null ? null : day.steps - day.baselineSteps;
  return (
    <Card>
      <CardContent className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Footprints className="size-4" aria-hidden />
              Žingsniai
            </p>
            <p className={cn("tabular mt-1 text-4xl font-semibold tracking-tight", day.steps === null && "text-muted-foreground")}>
              {day.steps === null ? "—" : formatNumber(day.steps)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Įprasta diena: {formatNumber(day.baselineSteps)} {day.baselineFromProfile ? "(iš profilio)" : "(pagal aktyvumo lygį)"}
              {diff !== null && diff !== 0 ? (
                <span className="text-foreground">
                  {" "}
                  · {diff > 0 ? "+" : "−"}
                  {formatNumber(Math.abs(diff))}
                </span>
              ) : null}
            </p>
          </div>
          <Button variant="secondary" onClick={onEdit}>
            <Pencil />
            {day.steps === null ? "Įrašyti" : "Keisti"}
          </Button>
        </div>
        {day.steps !== null && s.stepsAfterOverlap < s.steps ? (
          <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
            Apie {formatNumber(s.steps - s.stepsAfterOverlap)} žingsnių priskirta įrašytoms veikloms (pvz. ėjimui ar kūno kultūrai), todėl jie
            neskaičiuojami antrą kartą.
          </p>
        ) : null}
        <StepsChart data={day.history} baseline={day.baselineSteps} />
      </CardContent>
    </Card>
  );
}

function EnergyCard({ day }: { day: ActivityDay }) {
  const e = day.energy;
  const g = e.guideline;
  const pct = Math.min(100, (g.current / (g.high ?? g.low)) * 100);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Dienos kontekstas
          {e.kind === "adult_estimate" ? <DataBadge status="estimate" /> : null}
        </CardTitle>
        <CardDescription>Judėjimas, mityba ir energijos įvertis kartu.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="text-muted-foreground">{g.label}</span>
            <span className="tabular shrink-0 font-medium">
              {formatNumber(g.current)} / {g.high ? `${g.low}–${g.high}` : g.low} {g.unit}
            </span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${pct}%` }} />
            {g.high ? <span aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/40" style={{ left: `${(g.low / g.high) * 100}%` }} /> : null}
          </div>
          <p className="text-xs text-muted-foreground">PSO rekomendacija{g.high ? " suaugusiesiems" : " vaikams ir paaugliams"}. Skaičiuojamos vidutinio ir didelio intensyvumo veiklos.</p>
        </div>

        {e.kind === "adult_estimate" ? (
          <dl className="tabular grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Stat label="Įprasta diena" value={`${formatNumber(e.baseline.low)}–${formatNumber(e.baseline.high)}`} />
            <Stat label="Papildomas aktyvumas" value={`${formatNumber(e.additional.low)}–${formatNumber(e.additional.high)}`} />
            <Stat label="Iš viso (įvertis)" value={`${formatNumber(e.total.low)}–${formatNumber(e.total.high)}`} strong />
            <Stat label="Įrašytas maistas" value={e.intakeKcal === null ? "—" : formatNumber(e.intakeKcal)} />
          </dl>
        ) : (
          <div className="rounded-xl bg-muted p-3 text-sm">
            <p className="text-xs text-muted-foreground">Įrašytas maistas šiandien</p>
            <p className="tabular mt-0.5 font-semibold">{e.intakeKcal === null ? "Dar neįrašyta" : `${formatNumber(e.intakeKcal)} kcal`}</p>
          </div>
        )}
        {e.kind === "adult_estimate" ? <p className="-mt-2 text-xs text-muted-foreground">Visos reikšmės – kcal.</p> : null}

        <ul className="space-y-1.5 text-xs text-muted-foreground">
          {e.notes.map((n) => (
            <li key={n} className="flex gap-2">
              <span aria-hidden>•</span>
              <span>{n}</span>
            </li>
          ))}
          {!day.hasWeight && e.kind !== "adult_estimate" && e.reason === "missing_data" ? (
            <li className="flex gap-2">
              <span aria-hidden>•</span>
              <span>Įrašykite svorį (Pradžia → Svoris), kad matytumėte energijos įvertį.</span>
            </li>
          ) : null}
        </ul>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("rounded-xl bg-muted p-3", strong && "ring-1 ring-primary/40")}>
      <dt className="text-xs leading-tight text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-semibold">{value}</dd>
    </div>
  );
}

/* ───────────── dialogs ───────────── */

function StepsDialog({ open, onClose, date, current }: { open: boolean; onClose: () => void; date: string; current: number | null }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        {open ? <StepsForm date={date} current={current} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function StepsForm({ date, current, onClose }: { date: string; current: number | null; onClose: () => void }) {
  const [value, setValue] = useState(current === null ? "" : String(current));
  const [error, setError] = useState<string>();
  const { pending, run } = useAction();
  return (
    <>
      <DialogHeader>
        <DialogTitle>Žingsniai</DialogTitle>
        <DialogDescription>Visas dienos skaičius iš telefono ar laikrodžio ({date}).</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setStepsForDate({ date, steps: value }), onClose, (f) => setError(f.steps));
        }}
      >
        <Field label="Žingsniai" name="steps" inputMode="numeric" autoFocus placeholder="pvz. 8000" value={value} onChange={(e) => setValue(e.target.value)} error={error} />
        <div className="flex gap-2">
          {current !== null ? (
            <Button type="button" variant="destructive" size="lg" aria-label="Ištrinti dienos žingsnius" disabled={pending} onClick={() => run(() => deleteStepsForDate(date), onClose)}>
              <Trash2 />
            </Button>
          ) : null}
          <Button type="submit" size="lg" className="flex-1" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </div>
      </form>
    </>
  );
}

function ActivityDialog({ entry, date, onClose }: { entry: Partial<ActivityEntry> | null; date: string; onClose: () => void }) {
  return (
    <Dialog open={entry !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-md">
        {entry ? <ActivityForm key={entry.id ?? entry.type ?? "new"} entry={entry} date={date} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

const DURATION_CHIPS = [15, 30, 45, 60, 90];
const STEPS_OPTIONS = [
  { value: true, label: "Taip" },
  { value: false, label: "Ne" },
  { value: null, label: "Nežinau" },
] as const;

function ActivityForm({ entry, date, onClose }: { entry: Partial<ActivityEntry>; date: string; onClose: () => void }) {
  const [type, setType] = useState(entry.type ?? null);
  const [customName, setCustomName] = useState(entry.customName ?? "");
  const [duration, setDuration] = useState(entry.durationMin ? String(entry.durationMin) : "");
  const [intensity, setIntensity] = useState(entry.intensity ?? "moderate");
  const [stepsIncluded, setStepsIncluded] = useState<boolean | null>(entry.stepsIncluded ?? null);
  const [notes, setNotes] = useState(entry.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const { pending, run } = useAction();
  const onFoot = type !== null && ON_FOOT_TYPES.includes(type);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{entry.id ? "Redaguoti veiklą" : type === "pe_class" ? "Kūno kultūros pamoka" : "Nauja veikla"}</DialogTitle>
        <DialogDescription>Data: {date}</DialogDescription>
      </DialogHeader>
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => saveActivity({ id: entry.id, date, type: type ?? undefined, customName, durationMin: duration, intensity, stepsIncluded, notes }),
            onClose,
            setErrors,
          );
        }}
      >
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Veikla</legend>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
            {ACTIVITY_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                onClick={() => {
                  setType(t);
                  setErrors((e) => ({ ...e, type: undefined }));
                }}
                className={cn(
                  "min-h-11 rounded-xl bg-muted px-1.5 py-2 text-xs leading-tight font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                  type === t && "bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {t === "pe_class" ? "Kūno kultūra" : ACTIVITY_LABELS[t]}
              </button>
            ))}
          </div>
          {errors.type ? <p className="text-sm text-destructive">{errors.type}</p> : null}
        </fieldset>

        {type === "other" ? (
          <Field label="Kokia veikla?" name="customName" maxLength={80} placeholder="pvz. šokiai" value={customName} onChange={(e) => setCustomName(e.target.value)} error={errors.customName} />
        ) : null}

        <div className="space-y-2">
          <Field label="Trukmė (min)" name="durationMin" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} error={errors.durationMin} />
          <div className="flex flex-wrap gap-1.5">
            {DURATION_CHIPS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setDuration(String(m))}
                className={cn(
                  "tabular h-9 rounded-full bg-muted px-3 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                  duration === String(m) && "bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {m} min
              </button>
            ))}
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Intensyvumas</legend>
          <div className="grid gap-1.5" role="radiogroup">
            {INTENSITY_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={intensity === o.value}
                onClick={() => setIntensity(o.value)}
                className={cn(
                  "flex items-baseline justify-between gap-3 rounded-xl bg-muted px-3 py-2.5 text-left outline-none ring-1 ring-transparent transition-colors hover:bg-accent focus-visible:ring-ring",
                  intensity === o.value && "bg-primary/10 ring-primary/60",
                )}
              >
                <span className="text-sm font-medium">{o.label}</span>
                <span className="text-right text-xs text-muted-foreground">{o.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {onFoot ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Ar šios veiklos žingsniai jau įskaičiuoti į dienos žingsnius?</legend>
            <p className="text-xs text-muted-foreground">Pvz., jei telefonas ar laikrodis buvo su jumis. Taip išvengiama dvigubo skaičiavimo.</p>
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
              {STEPS_OPTIONS.map((o) => (
                <button
                  key={String(o.value)}
                  type="button"
                  role="radio"
                  aria-checked={stepsIncluded === o.value}
                  onClick={() => setStepsIncluded(o.value)}
                  className={cn(
                    "h-10 rounded-xl bg-muted text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                    stepsIncluded === o.value && "bg-primary text-primary-foreground hover:bg-primary",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="act-notes">Pastabos</Label>
          <Textarea id="act-notes" rows={2} maxLength={1000} placeholder="Neprivaloma" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <div className="flex gap-2">
          {entry.id ? (
            <Button type="button" variant="destructive" size="lg" aria-label="Ištrinti veiklą" disabled={pending} onClick={() => run(() => deleteActivity(entry.id), onClose)}>
              <Trash2 />
            </Button>
          ) : (
            <Button type="button" variant="secondary" size="lg" aria-label="Atšaukti" onClick={onClose}>
              <X />
            </Button>
          )}
          <Button type="submit" size="lg" className="flex-1" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </div>
      </form>
    </>
  );
}
