import Link from "next/link";
import { AlertTriangle, CheckCircle2, Circle, Droplets, Dumbbell, Footprints, Leaf, Moon, Scale, Timer, Utensils, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TargetsButton } from "./targets-dialog";
import { remainingLabel, todayNeeds, type NeedRow } from "@/lib/calc/targets";
import { ProgressRing } from "@/components/common/progress-ring";
import { NutrientBar } from "@/components/common/nutrient-bar";
import { StatCard } from "@/components/common/stat-card";
import { DataBadge, EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber, t } from "@/i18n";
import type { DashboardSummary, MealType } from "@/lib/dashboard";

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Pusryčiai",
  lunch: "Pietūs",
  dinner: "Vakarienė",
  snack: "Užkandžiai",
};

const INTENSITY_LABELS = { light: "lengvas", moderate: "vidutinis", vigorous: "intensyvus" } as const;

const fmt1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export function DashboardView({
  summary: s,
  isMinor,
  quickActions,
}: {
  summary: DashboardSummary;
  isMinor: boolean;
  quickActions: React.ReactNode;
}) {
  return (
    <div className="space-y-8">
      <CheckinStatus morningDone={s.checkins.morningDone} eveningDone={s.checkins.eveningDone} />
      {!s.hasGoals ? <GoalSetupCard isMinor={isMinor} /> : <TodayNeedsCard s={s} />}
      {quickActions}

      <div className="grid gap-4 lg:grid-cols-5">
        <NutritionCard s={s} className="lg:col-span-3" />
        <ActivityCard s={s} isMinor={isMinor} className="lg:col-span-2" />
      </div>

      <section aria-label="Dienos rodikliai" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Žingsniai"
          icon={Footprints}
          value={s.steps.value === null ? null : formatNumber(s.steps.value)}
          hint={
            s.steps.value === null
              ? s.steps.target
                ? `Orientyras: ${formatNumber(s.steps.target)}`
                : "Šiandien neįrašyta"
              : (remainingLabel(s.steps.value, s.steps.target, "") ?? undefined)
          }
        />
        <StatCard
          label={t("nutrients.water")}
          icon={Droplets}
          value={s.water.entries === 0 ? null : formatNumber(s.water.totalMl)}
          unit="ml"
          hint={
            s.water.entries === 0
              ? s.water.targetMl
                ? `Orientyras: ${formatNumber(s.water.targetMl)} ml`
                : "Šiandien neįrašyta"
              : (remainingLabel(s.water.totalMl, s.water.targetMl, "ml") ?? undefined)
          }
        />
        <StatCard
          label="Svoris"
          icon={Scale}
          value={s.weight.latestKg === null ? null : fmt1(s.weight.latestKg)}
          unit="kg"
          hint={weightHint(s)}
        />
        <StatCard
          label="Miegas"
          icon={Moon}
          value={s.morning?.sleepHours != null ? fmt1(s.morning.sleepHours) : null}
          unit="val."
          hint={s.morning?.sleepQuality ? `Kokybė: ${s.morning.sleepQuality}/5` : "Iš rytinės apklausos"}
        />
        <StatCard
          label="Energija"
          icon={Zap}
          value={s.morning?.energy != null ? `${s.morning.energy}/5` : null}
          hint={s.morning ? undefined : "Iš rytinės apklausos"}
        />
      </section>

      <RecoveryCard s={s} />
    </div>
  );
}

function weightHint(s: DashboardSummary): string | undefined {
  if (s.weight.latestKg === null) return "Dar nėra įrašų";
  if (s.weight.avg7Kg !== null && s.weight.avgCount >= 2) return `7 d. vidurkis: ${fmt1(s.weight.avg7Kg)} kg (${s.weight.avgCount} sv.)`;
  if (s.weight.latestDate) return `Įrašyta ${s.weight.latestDate}`;
  return undefined;
}

function CheckinStatus({ morningDone, eveningDone }: { morningDone: boolean; eveningDone: boolean }) {
  const item = (done: boolean, label: string, tab: "morning" | "evening") => (
    <li>
      <Link
        href={`/checkin?tab=${tab}`}
        className={cn(
          "flex h-9 items-center gap-2 rounded-full px-3 text-sm outline-none ring-1 ring-foreground/[0.06] transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
          done ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {done ? <CheckCircle2 className="size-4 text-primary" aria-hidden /> : <Circle className="size-4" aria-hidden />}
        {label}
        <span className="sr-only">{done ? "atlikta" : "neatlikta – pildyti"}</span>
      </Link>
    </li>
  );
  return (
    <ul aria-label="Dienos apklausos" className="flex flex-wrap gap-2">
      {item(morningDone, "Rytinė apklausa", "morning")}
      {item(eveningDone, "Vakarinė apklausa", "evening")}
    </ul>
  );
}

function NutritionCard({ s, className }: { s: DashboardSummary; className?: string }) {
  const n = s.nutrition;
  // Today's reference includes extra movement (see todayNeeds); never below the base target.
  const kcalRef = needsFor(s).kcalReference ?? n.kcalTarget;
  const empty = n.itemCount === 0;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Mityba šiandien
          {n.hasEstimates ? <DataBadge status="estimate" /> : null}
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>{n.kcalTarget || n.proteinTarget ? "Orientyrai – gairės, ne ribos." : "Suvartota pagal įrašus."}</span>
          {s.hasGoals ? <TargetsButton label="Keisti orientyrus" variant="ghost" className="-my-2 h-8 px-2 text-xs" /> : null}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <EmptyState
            icon={Utensils}
            title={n.kcalTarget ? `Šiandienos orientyras: ${formatNumber(n.kcalTarget)} kcal` : "Šiandien dar nieko neįrašyta"}
            body="Įrašykite, ką valgėte – čia matysite energiją, baltymus, angliavandenius, riebalus ir skaidulas."
            action={
              <Link href="/nutrition/add" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Pridėti maistą
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex flex-col items-center gap-3">
              <ProgressRing
                value={kcalRef ? n.totals.kcal / kcalRef : n.totals.kcal > 0 ? 1 : 0}
                size={136}
                thickness={12}
                label={`Suvartota ${formatNumber(n.totals.kcal)} kcal`}
              >
                <div>
                  <p className="tabular text-2xl font-semibold">{formatNumber(n.totals.kcal)}</p>
                  <p className="text-xs text-muted-foreground">
                    {kcalRef ? `iš ${formatNumber(kcalRef)} kcal` : "kcal"}
                  </p>
                </div>
              </ProgressRing>
              <ul className="grid w-full grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {(Object.keys(MEAL_LABELS) as MealType[]).map((m) => (
                  <li key={m} className="flex justify-between gap-2">
                    <span>{MEAL_LABELS[m]}</span>
                    <span className="tabular text-foreground">{formatNumber(n.byMeal[m])}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex-1 space-y-4">
              <NutrientBar label={t("nutrients.protein")} value={n.totals.protein} target={n.proteinTarget} unit="g" color="protein" />
              <NutrientBar label={t("nutrients.carbs")} value={n.totals.carbs} unit="g" color="carbs" />
              <NutrientBar label={t("nutrients.fat")} value={n.totals.fat} unit="g" color="fat" />
              <NutrientBar
                label={t("nutrients.fiber")}
                value={n.totals.fiber}
                target={n.fiberTarget}
                unit="g"
                color="fiber"
                incomplete={!n.totals.fiberComplete}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ActivityCard({ s, isMinor, className }: { s: DashboardSummary; isMinor: boolean; className?: string }) {
  const a = s.activity;
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Aktyvumas</CardTitle>
        <CardDescription>Žingsniai, veikla ir treniruotės.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <MiniStat icon={Timer} label="Aktyvios minutės" value={a.minutes > 0 ? formatNumber(a.minutes) : null} />
          <MiniStat
            icon={Dumbbell}
            label="Treniruotė"
            value={s.workout.status === "done" ? "Atlikta" : s.workout.status === "in_progress" ? "Vyksta" : null}
            sub={s.workout.name ?? (s.morning?.plannedWorkout ? `Planuota: ${s.morning.plannedWorkout}` : "Poilsio diena arba dar nepradėta")}
          />
        </div>

        {a.entries.length > 0 ? (
          <ul className="space-y-2">
            {a.entries.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-xl bg-muted px-3 py-2.5 text-sm">
                <span className="min-w-0">{e.label}</span>
                <span className="tabular text-muted-foreground">
                  {e.durationMin} min · {INTENSITY_LABELS[e.intensity]}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Papildomos veiklos šiandien neįrašyta.</p>
        )}

        {a.additionalKcal ? (
          <div className="space-y-1.5 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-muted-foreground">Papildoma energija</span>
              <DataBadge status="estimate" />
            </div>
            <p className="tabular text-lg font-semibold">
              {formatNumber(a.additionalKcal.low)}–{formatNumber(a.additionalKcal.high)} <span className="text-sm font-normal text-muted-foreground">kcal</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Apytikslis įvertis virš įprastos dienos. Tai ne kiekis, kurį „reikia suvalgyti“.
            </p>
          </div>
        ) : isMinor ? (
          <p className="text-xs text-muted-foreground">Svarbiausia – reguliarus judėjimas ir pakankama mityba, ne sudeginti kalorijų skaičiai.</p>
        ) : null}

        {a.overlapWarning ? (
          <p className="flex gap-2 text-xs text-warning">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Nenurodyta, ar ėjimo žingsniai jau įskaičiuoti. Kad nebūtų skaičiuojama du kartus, laikoma, kad įskaičiuoti.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function MiniStat({ icon: Icon, label, value, sub }: { icon: typeof Timer; label: string; value: string | null; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-muted p-3">
      <p className="flex items-start gap-1.5 text-xs leading-tight text-muted-foreground">
        <Icon className="mt-px size-3.5 shrink-0" aria-hidden />
        <span>{label}</span>
      </p>
      <p className={cn("tabular mt-1 text-lg font-semibold", value === null && "text-muted-foreground")}>{value ?? "—"}</p>
      {sub ? <p className="truncate text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

function RecoveryCard({ s }: { s: DashboardSummary }) {
  const m = s.morning;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Atsistatymas</CardTitle>
        <CardDescription>Iš šiandienos rytinės apklausos.</CardDescription>
      </CardHeader>
      <CardContent>
        {m ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MiniStat icon={Moon} label="Miegas" value={m.sleepHours !== null ? `${formatNumber(m.sleepHours, { maximumFractionDigits: 1 })} val.` : null} sub={m.sleepQuality ? `Kokybė ${m.sleepQuality}/5` : undefined} />
            <MiniStat icon={Zap} label="Energija" value={m.energy ? `${m.energy}/5` : null} />
            <MiniStat icon={Dumbbell} label="Raumenų maudimas" value={m.soreness ? `${m.soreness}/5` : null} />
            <div className="col-span-2 rounded-xl bg-muted p-3 text-sm sm:col-span-4">
              <p className="text-xs text-muted-foreground">Neįprastas skausmas</p>
              <p className="mt-1">{m.painNotes?.trim() ? m.painNotes : "Nenurodyta"}</p>
              {m.painNotes?.trim() ? <p className="mt-1.5 text-xs text-muted-foreground">Jei skausmas neįprastas, stiprėja ar nepraeina – pasitarkite su gydytoju ar kineziterapeutu.</p> : null}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={Moon}
            title="Šiandien apklausa neatlikta"
            body="Atsakykite į kelis klausimus apie miegą, energiją ir raumenų skausmą."
            action={
              <Link href="/checkin?tab=morning" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Pildyti rytinę apklausą
              </Link>
            }
          />
        )}
      </CardContent>
    </Card>
  );
}

function needsFor(s: DashboardSummary) {
  return todayNeeds({
    kcal: { eaten: s.nutrition.totals.kcal, target: s.nutrition.kcalTarget, activity: s.activity.additionalKcal },
    protein: { eaten: s.nutrition.totals.protein, target: s.nutrition.proteinTarget },
    fiber: { eaten: s.nutrition.totals.fiber, target: s.nutrition.fiberTarget },
    water: { ml: s.water.totalMl, target: s.water.targetMl },
    steps: { count: s.steps.value, target: s.steps.target },
  });
}

const NEED_ICON: Record<NeedRow["id"], typeof Utensils> = { kcal: Utensils, protein: Dumbbell, fiber: Leaf, water: Droplets, steps: Footprints };
const NEED_COLOR: Record<NeedRow["id"], string> = { kcal: "text-kcal", protein: "text-protein", fiber: "text-fiber", water: "text-water", steps: "text-primary" };

/** "Šiandien dar trūksta" — what's left to today's references, with a practical tip each. Reached = done, never "over". */
function TodayNeedsCard({ s }: { s: DashboardSummary }) {
  const { rows, activityKcal } = needsFor(s);
  if (!rows.length) return null;
  const open = rows.filter((r) => !r.reached);
  return (
    <section aria-labelledby="needs-title" className="space-y-3 rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="needs-title" className="font-semibold">
          {open.length ? "Šiandien dar trūksta" : "Šiandienos orientyrai pasiekti"}
        </h2>
        <span className="tabular text-xs text-muted-foreground">
          {rows.length - open.length}/{rows.length}
        </span>
      </div>
      <ul className="space-y-2">
        {rows.map((r) => {
          const Icon = NEED_ICON[r.id];
          return (
            <li key={r.id} className="flex items-start gap-3 rounded-2xl bg-muted/60 p-3">
              <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-background", r.reached ? "text-primary" : NEED_COLOR[r.id])}>
                {r.reached ? <CheckCircle2 className="size-4" aria-hidden /> : <Icon className="size-4" aria-hidden />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium">{r.label}</span>
                  <span className={cn("tabular shrink-0", r.reached ? "text-primary" : "font-semibold")}>
                    {r.reached ? "pasiekta" : `liko ${formatNumber(r.left)}${r.unit ? ` ${r.unit}` : ""}`}
                  </span>
                </span>
                {!r.reached || r.id === "kcal" ? <span className="block text-xs text-muted-foreground">{r.hint}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
      {activityKcal > 0 ? (
        <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
          <DataBadge status="estimate" className="shrink-0" />
          Judėjimo energija – apytikslis įvertis (imame mažesnę ribą). Tai ne „uždirbtas“ maistas: tiesiog aktyvią dieną kūnui reikia daugiau.
        </p>
      ) : null}
    </section>
  );
}

/** Shown until daily targets exist: the AI coach proposes them (pops up once automatically). */
function GoalSetupCard({ isMinor }: { isMinor: boolean }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-primary/10 p-4 ring-1 ring-primary/30 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="font-medium">Nustatykite dienos orientyrus</p>
        <p className="text-sm text-muted-foreground">
          AI treneris pasiūlys {isMinor ? "baltymų, skaidulų, vandens ir žingsnių" : "kalorijų, baltymų, skaidulų, vandens ir žingsnių"} orientyrus pagal jūsų ūgį, svorį ir tikslus – tada matysite, kiek liko.
        </p>
      </div>
      <TargetsButton label="Sukurti su AI treneriu" autoOpen className="shrink-0" />
    </section>
  );
}
