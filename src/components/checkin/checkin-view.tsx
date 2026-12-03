"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Bot, CheckCircle2, Info, Loader2, Moon, Pencil, RefreshCw, Sparkles, Sun, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/auth/form-parts";
import { ErrorState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import type { Insight } from "@/lib/checkins";
import { MOOD_CHIPS } from "@/lib/validation/checkins";
import type { CheckinDay } from "@/server/dal/checkins";
import { generateEveningReflection, generateMorningAnalysis, saveEveningCheckin, saveMorningCheckin } from "@/server/actions/checkins";

type Tab = "morning" | "evening";
const s = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export function CheckinView({ day, today, initialTab }: { day: CheckinDay; today: string; initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [editing, setEditing] = useState<Record<Tab, boolean>>({ morning: !day.morning, evening: !day.evening });
  const isToday = day.date === today;

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Apklausa" className="grid grid-cols-2 gap-1 rounded-2xl bg-card p-1 ring-1 ring-foreground/[0.06]">
        {(["morning", "evening"] as const).map((t) => {
          const done = t === "morning" ? !!day.morning : !!day.evening;
          return (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                tab === t ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "morning" ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
              {t === "morning" ? "Rytas" : "Vakaras"}
              {done ? <CheckCircle2 className={cn("size-4", tab === t ? "text-background" : "text-primary")} aria-label="atlikta" /> : null}
            </button>
          );
        })}
      </div>

      {tab === "morning" ? (
        editing.morning || !day.morning ? (
          <MorningForm day={day} isToday={isToday} aiConfigured={day.aiConfigured} onSaved={() => setEditing((e) => ({ ...e, morning: false }))} />
        ) : (
          <>
            <MorningSummary day={day} onEdit={() => setEditing((e) => ({ ...e, morning: true }))} />
            <InsightsCard insights={day.morningInsights} />
            <AiCard
              kind="morning"
              date={day.date}
              text={day.morning.aiAnalysis}
              configured={day.aiConfigured}
              generate={() => generateMorningAnalysis(day.date)}
            />
          </>
        )
      ) : editing.evening || !day.evening ? (
        <EveningForm day={day} isToday={isToday} aiConfigured={day.aiConfigured} onSaved={() => setEditing((e) => ({ ...e, evening: false }))} />
      ) : (
        <>
          <EveningSummary day={day} onEdit={() => setEditing((e) => ({ ...e, evening: true }))} />
          {day.eveningInsights.length ? <InsightsCard insights={day.eveningInsights} /> : null}
          <AiCard kind="evening" date={day.date} text={day.evening.aiReflection} configured={day.aiConfigured} generate={() => generateEveningReflection(day.date)} />
        </>
      )}
    </div>
  );
}

/* ───────────── controls ───────────── */

function Scale({
  label,
  hint,
  value,
  onChange,
  low,
  high,
}: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (v: number | null) => void;
  low: string;
  high: string;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      {hint ? <p className="-mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} iš 5${n === 1 ? ` – ${low}` : n === 5 ? ` – ${high}` : ""}`}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "tabular h-11 rounded-xl bg-muted text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
              value === n && "bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
  );
}

function Chips({ options, value, onPick }: { options: readonly string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onPick(value === o ? "" : o)}
          className={cn(
            "h-9 rounded-full bg-muted px-3 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
            value === o && "bg-primary text-primary-foreground hover:bg-primary",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

function TextArea({ id, label, value, onChange, placeholder, rows = 2, max }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; max: number }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} rows={rows} maxLength={max} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function SubmitBar({ pending, label }: { pending: boolean; label: string }) {
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : null}
      {label}
    </Button>
  );
}

/* ───────────── morning ───────────── */

function MorningForm({ day, isToday, aiConfigured, onSaved }: { day: CheckinDay; isToday: boolean; aiConfigured: boolean; onSaved: () => void }) {
  const m = day.morning;
  const [sleepHours, setSleepHours] = useState(s(m?.sleepHours));
  const [sleepQuality, setSleepQuality] = useState<number | null>(m?.sleepQuality ?? null);
  const [energy, setEnergy] = useState<number | null>(m?.energy ?? null);
  const [mood, setMood] = useState(m?.mood ?? "");
  const [soreness, setSoreness] = useState<number | null>(m?.soreness ?? null);
  const [painNotes, setPainNotes] = useState(m?.painNotes ?? "");
  const [plannedWorkout, setPlannedWorkout] = useState(m?.plannedWorkout ?? "");
  const [weightKg, setWeightKg] = useState(s(m?.weightKg));
  const [notes, setNotes] = useState(m?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setFormError(null);
          const res = await saveMorningCheckin({ date: day.date, sleepHours, sleepQuality, energy, mood, soreness, painNotes, plannedWorkout, weightKg, notes });
          if (res.status === "error") {
            setErrors(res.fieldErrors ?? {});
            setFormError(res.message ?? "Nepavyko išsaugoti.");
            return;
          }
          toast.success(res.message ?? "Išsaugota.");
          onSaved();
          if (aiConfigured) {
            const ai = await generateMorningAnalysis(day.date);
            if (ai.status === "error") toast.error(ai.message ?? "AI analizė nepavyko.");
          }
        });
      }}
    >
      <div>
        <h2 className="text-lg font-semibold">{isToday ? "Labas rytas!" : "Rytinė apklausa"}</h2>
        <p className="text-sm text-muted-foreground">Atsakykite tik į tuos klausimus, į kuriuos norite.</p>
      </div>
      {formError ? <ErrorState title={formError} /> : null}

      <Card>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Field label="1. Kiek valandų miegojote?" name="sleepHours" inputMode="decimal" placeholder="pvz. 7,5" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} error={errors.sleepHours} />
            <Chips options={["5", "6", "7", "8", "9"]} value={sleepHours} onPick={setSleepHours} />
          </div>
          <Scale label="2. Kokia buvo miego kokybė?" value={sleepQuality} onChange={setSleepQuality} low="Labai prasta" high="Puiki" />
          <Scale label="3. Kokia jūsų energija?" value={energy} onChange={setEnergy} low="Labai maža" high="Labai daug" />
          <div className="space-y-2">
            <Field label="4. Kaip jaučiatės emociškai?" name="mood" maxLength={300} placeholder="Savais žodžiais arba pasirinkite" value={mood} onChange={(e) => setMood(e.target.value)} error={errors.mood} />
            <Chips options={MOOD_CHIPS} value={mood} onPick={setMood} />
          </div>
          <Scale label="5. Ar skauda raumenis?" value={soreness} onChange={setSoreness} low="Visai neskauda" high="Labai skauda" />
          <TextArea id="pain" label="6. Ar jaučiate neįprastą skausmą ar diskomfortą?" value={painNotes} onChange={setPainNotes} placeholder="Neprivaloma. Pvz. kur ir kaip skauda" max={1000} />
          <Field label="7. Kokia šiandien planuojama treniruotė?" name="plannedWorkout" maxLength={300} placeholder="pvz. Kojos, bėgimas, poilsio diena" value={plannedWorkout} onChange={(e) => setPlannedWorkout(e.target.value)} error={errors.plannedWorkout} />
          <Field label="8. Dabartinis svoris (kg)" name="weightKg" inputMode="decimal" placeholder="Neprivaloma" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} error={errors.weightKg} hint="Įrašomas ir kaip šios dienos svėrimas skiltyje „Kūno progresas“." />
          <TextArea id="notes" label="9. Papildomos pastabos" value={notes} onChange={setNotes} placeholder="Neprivaloma" max={2000} />
        </CardContent>
      </Card>
      <SubmitBar pending={pending} label={m ? "Išsaugoti pakeitimus" : aiConfigured ? "Išsaugoti ir gauti apžvalgą" : "Išsaugoti"} />
    </form>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (value === null || value === "") return null;
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

const time = (iso: string) => new Intl.DateTimeFormat("lt-LT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vilnius" }).format(new Date(iso));

function MorningSummary({ day, onEdit }: { day: CheckinDay; onEdit: () => void }) {
  const m = day.morning!;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Sun className="size-4 text-primary" aria-hidden />
            Rytinė apklausa
          </CardTitle>
          <CardDescription>Užpildyta {time(m.submittedAt)}</CardDescription>
        </div>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil />
          Redaguoti
        </Button>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border">
          <Row label="Miegas" value={m.sleepHours !== null ? `${formatNumber(m.sleepHours)} val.` : null} />
          <Row label="Miego kokybė" value={m.sleepQuality !== null ? `${m.sleepQuality}/5` : null} />
          <Row label="Energija" value={m.energy !== null ? `${m.energy}/5` : null} />
          <Row label="Nuotaika" value={m.mood} />
          <Row label="Raumenų skausmas" value={m.soreness !== null ? `${m.soreness}/5` : null} />
          <Row label="Neįprastas skausmas" value={m.painNotes} />
          {m.painNotes?.trim() ? <p className="py-2 text-xs text-muted-foreground">Programa skausmo nevertina. Jei jis neįprastas, stiprėja ar nepraeina – kreipkitės į gydytoją ar kineziterapeutą.</p> : null}
          <Row label="Planuojama treniruotė" value={m.plannedWorkout} />
          <Row label="Svoris" value={m.weightKg !== null ? `${formatNumber(m.weightKg)} kg` : null} />
          <Row label="Pastabos" value={m.notes} />
        </dl>
      </CardContent>
    </Card>
  );
}

/* ───────────── evening ───────────── */

const WORKOUT_OPTIONS = [
  { value: true, label: "Taip" },
  { value: false, label: "Ne" },
  { value: null, label: "Nebuvo planuota" },
] as const;

function EveningForm({ day, isToday, aiConfigured, onSaved }: { day: CheckinDay; isToday: boolean; aiConfigured: boolean; onSaved: () => void }) {
  const ev = day.evening;
  const [workoutDone, setWorkoutDone] = useState<boolean | null | undefined>(ev ? ev.workoutDone : undefined);
  const [energy, setEnergy] = useState<number | null>(ev?.energy ?? null);
  const [nutritionRating, setNutritionRating] = useState<number | null>(ev?.nutritionRating ?? null);
  const [mealSatisfaction, setMealSatisfaction] = useState<number | null>(ev?.mealSatisfaction ?? null);
  const [mood, setMood] = useState(ev?.mood ?? "");
  const [painNotes, setPainNotes] = useState(ev?.painNotes ?? "");
  const [wentWell, setWentWell] = useState(ev?.wentWell ?? "");
  const [improveTomorrow, setImproveTomorrow] = useState(ev?.improveTomorrow ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const planned = day.morning?.plannedWorkout;

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setFormError(null);
          const res = await saveEveningCheckin({ date: day.date, workoutDone, energy, nutritionRating, mealSatisfaction, mood, painNotes, wentWell, improveTomorrow });
          if (res.status === "error") return setFormError(res.message ?? "Nepavyko išsaugoti.");
          toast.success(res.message ?? "Išsaugota.");
          onSaved();
          if (aiConfigured) {
            const ai = await generateEveningReflection(day.date);
            if (ai.status === "error") toast.error(ai.message ?? "AI refleksija nepavyko.");
          }
        });
      }}
    >
      <div>
        <h2 className="text-lg font-semibold">{isToday ? "Kaip praėjo diena?" : "Vakarinė apklausa"}</h2>
        <p className="text-sm text-muted-foreground">Neprivaloma. Užtruks apie minutę.</p>
      </div>
      {formError ? <ErrorState title={formError} /> : null}
      <Card>
        <CardContent className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Ar atlikote planuotą treniruotę?</legend>
            {planned ? <p className="-mt-1 text-xs text-muted-foreground">Ryte planavote: „{planned}“</p> : null}
            <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
              {WORKOUT_OPTIONS.map((o) => (
                <button
                  key={String(o.value)}
                  type="button"
                  role="radio"
                  aria-checked={workoutDone === o.value}
                  onClick={() => setWorkoutDone(workoutDone === o.value ? undefined : o.value)}
                  className={cn(
                    "min-h-11 rounded-xl bg-muted px-2 text-sm leading-tight outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                    workoutDone === o.value && "bg-primary text-primary-foreground hover:bg-primary",
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </fieldset>
          <Scale label="Kokia buvo energija?" value={energy} onChange={setEnergy} low="Labai maža" high="Labai daug" />
          <Scale label="Kaip vertinate savo mitybą?" value={nutritionRating} onChange={setNutritionRating} low="Prastai" high="Puikiai" />
          <Scale label="Ar buvote patenkinti valgiais?" value={mealSatisfaction} onChange={setMealSatisfaction} low="Visai ne" high="Labai" />
          <div className="space-y-2">
            <Field label="Kokia nuotaika?" name="mood" maxLength={300} value={mood} onChange={(e) => setMood(e.target.value)} />
            <Chips options={MOOD_CHIPS} value={mood} onPick={setMood} />
          </div>
          <TextArea id="e-pain" label="Ar jautėte neįprastą skausmą?" value={painNotes} onChange={setPainNotes} placeholder="Neprivaloma" max={1000} />
          <TextArea id="e-well" label="Kas šiandien pavyko?" value={wentWell} onChange={setWentWell} placeholder="Net ir smulkmenos" max={1000} />
          <TextArea id="e-improve" label="Ką norėtumėte pagerinti rytoj?" value={improveTomorrow} onChange={setImproveTomorrow} placeholder="Vienas konkretus dalykas" max={1000} />
        </CardContent>
      </Card>
      <SubmitBar pending={pending} label={ev ? "Išsaugoti pakeitimus" : aiConfigured ? "Išsaugoti ir gauti refleksiją" : "Išsaugoti"} />
    </form>
  );
}

function EveningSummary({ day, onEdit }: { day: CheckinDay; onEdit: () => void }) {
  const e = day.evening!;
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Moon className="size-4 text-primary" aria-hidden />
            Vakarinė apklausa
          </CardTitle>
          <CardDescription>Užpildyta {time(e.submittedAt)}</CardDescription>
        </div>
        <Button variant="secondary" size="sm" onClick={onEdit}>
          <Pencil />
          Redaguoti
        </Button>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border">
          <Row label="Treniruotė" value={e.workoutDone === true ? "Atlikta" : e.workoutDone === false ? "Neatlikta" : "Nebuvo planuota"} />
          <Row label="Energija" value={e.energy !== null ? `${e.energy}/5` : null} />
          <Row label="Mityba" value={e.nutritionRating !== null ? `${e.nutritionRating}/5` : null} />
          <Row label="Pasitenkinimas valgiais" value={e.mealSatisfaction !== null ? `${e.mealSatisfaction}/5` : null} />
          <Row label="Nuotaika" value={e.mood} />
          <Row label="Neįprastas skausmas" value={e.painNotes} />
          {e.painNotes?.trim() ? <p className="py-2 text-xs text-muted-foreground">Programa skausmo nevertina. Jei jis neįprastas, stiprėja ar nepraeina – kreipkitės į gydytoją ar kineziterapeutą.</p> : null}
          <Row label="Kas pavyko" value={e.wentWell} />
          <Row label="Rytoj pagerinti" value={e.improveTomorrow} />
        </dl>
      </CardContent>
    </Card>
  );
}

/* ───────────── insights & AI ───────────── */

const TONE = {
  attention: { icon: AlertTriangle, cls: "text-warning" },
  positive: { icon: ThumbsUp, cls: "text-primary" },
  info: { icon: Info, cls: "text-muted-foreground" },
} as const;

function InsightsCard({ insights }: { insights: Insight[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pagal jūsų duomenis</CardTitle>
        <CardDescription>Apskaičiuota iš jūsų įrašų – ne AI.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {insights.map((i) => {
            const T = TONE[i.tone];
            return (
              <li key={i.text} className="flex gap-3 text-sm">
                <T.icon className={cn("mt-0.5 size-4 shrink-0", T.cls)} aria-hidden />
                <span>{i.text}</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

function AiCard({
  kind,
  text,
  configured,
  generate,
}: {
  kind: Tab;
  date: string;
  text: string | null;
  configured: boolean;
  generate: () => Promise<{ status: "success" | "error"; message?: string }>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const title = kind === "morning" ? "AI rytinė apžvalga" : "AI dienos refleksija";
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-4 text-primary" aria-hidden />
            {title}
          </CardTitle>
          <CardDescription>Sugeneruota AI pagal jūsų įrašus. Tai ne medicininė konsultacija.</CardDescription>
        </div>
        {configured && text ? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Generuoti iš naujo"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await generate();
                if (r.status === "error") setError(r.message ?? "Nepavyko.");
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {!configured ? (
          <p className="flex gap-2 rounded-xl bg-muted px-3 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            AI dar nesukonfigūruotas: serveryje nėra AI rakto (GEMINI_API_KEY arba ANTHROPIC_API_KEY). Kol kas matote tik apskaičiuotas įžvalgas aukščiau.
          </p>
        ) : text ? (
          <div className="space-y-2 text-sm leading-relaxed whitespace-pre-wrap">{text}</div>
        ) : (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await generate();
                if (r.status === "error") setError(r.message ?? "Nepavyko.");
              })
            }
          >
            {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {pending ? "Generuojama…" : "Gauti AI įžvalgas"}
          </Button>
        )}
        {error ? <ErrorState title={error} /> : null}
      </CardContent>
    </Card>
  );
}
