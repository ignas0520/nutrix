"use client";

import { useState, useTransition } from "react";
import { Bell, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WEEKDAYS, type ReminderSettings } from "@/lib/reminders";
import { saveReminders } from "@/server/actions/goals";

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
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

const TimeInput = ({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) => (
  <input
    type="time"
    aria-label={label}
    value={value}
    disabled={disabled}
    onChange={(e) => onChange(e.target.value)}
    className="tabular h-9 rounded-lg bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
  />
);

/**
 * Reminder settings. Reminders appear inside NUTRIX (dashboard) after the
 * chosen time when the thing isn't logged yet. No browser notification
 * permission is requested: push notifications aren't set up (docs/REMINDERS.md).
 */
export function ReminderSettingsForm({ initial }: { initial: ReminderSettings }) {
  const [s, setS] = useState(initial);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(s) !== JSON.stringify(initial);
  const off = !s.enabled;

  const row = (label: string, on: boolean, setOn: (v: boolean) => void, children: React.ReactNode) => (
    <li className={cn("space-y-2 rounded-2xl bg-muted p-3", off && "opacity-50")}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <Switch on={on} onChange={setOn} label={label} />
      </div>
      {on ? <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{children}</div> : null}
    </li>
  );

  return (
    <section aria-labelledby="sec-reminders" className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="sec-reminders" className="flex items-center gap-2 text-base font-semibold">
            <Bell className="size-4 text-primary" aria-hidden />
            Priminimai
          </h2>
          <p className="text-sm text-muted-foreground">Švelnūs priminimai, kai atidarote NUTRIX. Kiekvieną galite išjungti atskirai.</p>
        </div>
        <Switch on={s.enabled} onChange={(enabled) => setS({ ...s, enabled })} label="Visi priminimai" />
      </div>

      <ul className="space-y-2">
        {row("Vanduo", s.water.on, (on) => setS({ ...s, water: { ...s.water, on } }), (
          <>
            Jei neįrašyta iki
            <TimeInput label="Vandens priminimo laikas" value={s.water.time} disabled={off} onChange={(time) => setS({ ...s, water: { ...s.water, time } })} />
          </>
        ))}
        {row("Treniruotė", s.workout.on, (on) => setS({ ...s, workout: { ...s.workout, on } }), (
          <>
            <span className="flex flex-wrap gap-1" role="group" aria-label="Treniruočių dienos">
              {WEEKDAYS.map((d, i) => {
                const n = i + 1;
                const sel = s.workout.days.includes(n);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={sel}
                    disabled={off}
                    onClick={() => setS({ ...s, workout: { ...s.workout, days: sel ? s.workout.days.filter((x) => x !== n) : [...s.workout.days, n].sort() } })}
                    className={cn("h-8 min-w-9 rounded-lg px-2 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50", sel ? "bg-primary text-primary-foreground" : "bg-background")}
                  >
                    {d}
                  </button>
                );
              })}
            </span>
            nuo
            <TimeInput label="Treniruotės priminimo laikas" value={s.workout.time} disabled={off} onChange={(time) => setS({ ...s, workout: { ...s.workout, time } })} />
          </>
        ))}
        {row("Savijauta", s.checkin.on, (on) => setS({ ...s, checkin: { ...s.checkin, on } }), (
          <>
            Rytinė nuo
            <TimeInput label="Rytinės apklausos laikas" value={s.checkin.morning} disabled={off} onChange={(morning) => setS({ ...s, checkin: { ...s.checkin, morning } })} />
            vakarinė nuo
            <TimeInput label="Vakarinės apklausos laikas" value={s.checkin.evening} disabled={off} onChange={(evening) => setS({ ...s, checkin: { ...s.checkin, evening } })} />
          </>
        ))}
        {row("Savaitės apžvalga", s.review.on, (on) => setS({ ...s, review: { ...s.review, on } }), (
          <>
            <select
              aria-label="Apžvalgos diena"
              value={s.review.weekday}
              disabled={off}
              onChange={(e) => setS({ ...s, review: { ...s.review, weekday: Number(e.target.value) } })}
              className="h-9 rounded-lg bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </select>
            nuo
            <TimeInput label="Apžvalgos priminimo laikas" value={s.review.time} disabled={off} onChange={(time) => setS({ ...s, review: { ...s.review, time } })} />
          </>
        ))}
      </ul>

      <p className="flex gap-2 rounded-2xl bg-muted/60 p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Priminimai rodomi pradžios ekrane, kai atidarote programą. Telefono pranešimai (kai programa uždaryta) dar neįdiegti – NUTRIX jų nesiunčia ir leidimo neprašo.
      </p>

      <Button
        className="w-full sm:w-auto"
        disabled={pending || !dirty}
        onClick={() =>
          start(async () => {
            const res = await saveReminders(s);
            if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
            toast.success(res.message ?? "Išsaugota.");
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : null}
        Išsaugoti priminimus
      </Button>
    </section>
  );
}
