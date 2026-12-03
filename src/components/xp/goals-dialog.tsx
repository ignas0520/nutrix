"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { WeeklyGoals } from "@/lib/goals";
import { saveWeeklyGoals } from "@/server/actions/goals";

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const STEP_OPTIONS = [4000, 5000, 6000, 7000, 8000, 10000, 12000];

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn("relative h-7 w-12 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50", on ? "bg-primary" : "bg-muted")}
    >
      <span className={cn("absolute top-1 size-5 rounded-full bg-background shadow transition-transform", on ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}

const Select = ({ value, onChange, options, label, disabled }: { value: number; onChange: (n: number) => void; options: Array<[number, string]>; label: string; disabled?: boolean }) => (
  <select
    aria-label={label}
    value={value}
    disabled={disabled}
    onChange={(e) => onChange(Number(e.target.value))}
    className="tabular h-9 rounded-lg bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
  >
    {options.map(([v, l]) => (
      <option key={v} value={v}>
        {l}
      </option>
    ))}
  </select>
);

/** Choose, change or switch off the optional weekly goals. */
export function GoalsDialog({ open, onClose, goals }: { open: boolean; onClose: () => void; goals: WeeklyGoals }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-md">
        {open ? <GoalsForm goals={goals} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function GoalsForm({ goals, onClose }: { goals: WeeklyGoals; onClose: () => void }) {
  const [g, setG] = useState(goals);
  const [pending, start] = useTransition();
  const days = DAYS.map((d) => [d, `${d} d.`] as [number, string]);
  const row = (label: string, hint: string, on: boolean, setOn: (v: boolean) => void, control?: React.ReactNode) => (
    <li className={cn("space-y-2 rounded-2xl bg-muted p-3", !g.enabled && "opacity-50")}>
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{label}</span>
          <span className="block text-[11px] text-muted-foreground">{hint}</span>
        </span>
        <Toggle on={on} onChange={setOn} label={label} />
      </div>
      {control && on ? <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{control}</div> : null}
    </li>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Savaitės tikslai</DialogTitle>
        <DialogDescription>Pasirinkite, kas jums tinka. Savaitė laikoma pavykusia, kai pasiekiate bent pusę įjungtų tikslų. Praleista diena – ne nesėkmė.</DialogDescription>
      </DialogHeader>
      <div className="flex items-center justify-between rounded-2xl bg-primary/10 p-3 ring-1 ring-primary/30">
        <span className="text-sm font-medium">Rodyti savaitės tikslus</span>
        <Toggle on={g.enabled} onChange={(enabled) => setG({ ...g, enabled })} label="Rodyti savaitės tikslus" />
      </div>
      <ul className="space-y-2">
        {row("Treniruotės", "Užbaigtos treniruotės per savaitę", g.workouts.on, (on) => setG({ ...g, workouts: { ...g.workouts, on } }), (
          <>
            <Select label="Treniruočių skaičius" value={g.workouts.count} onChange={(count) => setG({ ...g, workouts: { ...g.workouts, count } })} options={DAYS.map((d) => [d, String(d)])} />
            per savaitę
          </>
        ))}
        {row("Žingsniai", "Dienos, kai pasiekiate savo žingsnių skaičių", g.steps.on, (on) => setG({ ...g, steps: { ...g.steps, on } }), (
          <>
            <Select label="Dienų skaičius" value={g.steps.days} onChange={(d) => setG({ ...g, steps: { ...g.steps, days: d } })} options={days} />
            po
            <Select label="Žingsnių skaičius" value={g.steps.steps} onChange={(steps) => setG({ ...g, steps: { ...g.steps, steps } })} options={STEP_OPTIONS.map((n) => [n, n.toLocaleString("lt-LT")])} />
            žingsnių
          </>
        ))}
        {row("Savijauta", "Rytinė ar vakarinė apklausa", g.checkins.on, (on) => setG({ ...g, checkins: { ...g.checkins, on } }), (
          <>
            <Select label="Dienų skaičius" value={g.checkins.days} onChange={(d) => setG({ ...g, checkins: { ...g.checkins, days: d } })} options={days} />
            per savaitę
          </>
        ))}
        {row("Maisto įrašai", "Dienos, kai įrašėte bent vieną valgį", g.food.on, (on) => setG({ ...g, food: { ...g.food, on } }), (
          <>
            <Select label="Dienų skaičius" value={g.food.days} onChange={(d) => setG({ ...g, food: { ...g.food, days: d } })} options={days} />
            per savaitę
          </>
        ))}
        {row("Naujas šablonas", "Užbaigti treniruotę pagal anksčiau nenaudotą šabloną", g.newTemplate.on, (on) => setG({ ...g, newTemplate: { on } }))}
      </ul>
      <Button
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await saveWeeklyGoals(g);
            if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
            toast.success(res.message ?? "Išsaugota.");
            onClose();
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : null}
        Išsaugoti
      </Button>
    </>
  );
}
