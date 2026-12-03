import type { LucideIcon } from "lucide-react";
import { Crown, Droplets, Dumbbell, Flame, Lock, Moon, ScanBarcode, Sparkles, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { XP_RULES, type Badge } from "@/lib/xp";
import type { ProgressSummary } from "@/server/dal/xp";
import { WeeklyGoalsPanel } from "./weekly-goals";
import { LevelBadge } from "./level-badge";

const ICONS: Record<Badge["icon"], LucideIcon> = {
  spark: Sparkles,
  flame: Flame,
  dumbbell: Dumbbell,
  star: Star,
  droplet: Droplets,
  moon: Moon,
  scan: ScanBarcode,
  crown: Crown,
};

const WEEKDAY = new Intl.DateTimeFormat("lt-LT", { weekday: "short", timeZone: "UTC" });

export function AchievementsView({ xp, isMinor }: { xp: ProgressSummary; isMinor: boolean }) {
  const { level, weekly } = xp;
  const pct = Math.min(100, (level.intoLevel / level.forNext) * 100);
  const maxWeek = Math.max(50, ...xp.week.map((d) => d.xp));
  const unlocked = xp.badges.filter((b) => b.unlocked).length;

  const rules: Array<[string, string]> = [
    ["Pirmas valgymas dienoje", `+${XP_RULES.firstMeal}`],
    ["Kiekvienas kitas valgymas (iki 4)", `+${XP_RULES.extraMeal}`],
    ["Vanduo", `+${XP_RULES.water}`],
    ["Žingsniai", `+${XP_RULES.steps}`],
    ["Veikla", `+${XP_RULES.activity}`],
    ["Užbaigta treniruotė (iki 2 per dieną)", `+${XP_RULES.workout}`],
    ["Rytinė apklausa", `+${XP_RULES.morning}`],
    ["Vakarinė apklausa", `+${XP_RULES.evening}`],
    ...(isMinor ? [] : ([["Svėrimasis", `+${XP_RULES.weighIn}`]] as Array<[string, string]>)),
    ["Pilna diena: 3 valgymai, vanduo ir judėjimas", `+${XP_RULES.fullDay}`],
  ];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <LevelBadge level={level.level} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">{level.title}</p>
            <p className="text-2xl font-semibold">{level.level} lygis</p>
            <p className="tabular text-sm text-muted-foreground">Iš viso {formatNumber(level.totalXp)} XP</p>
          </div>
        </div>
        <div className="relative mt-4 h-2.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
        </div>
        <p className="tabular relative mt-1.5 text-xs text-muted-foreground">
          Iki {level.level + 1} lygio liko {formatNumber(level.forNext - level.intoLevel)} XP
        </p>
      </section>

      <section aria-label="Serija" className="grid grid-cols-3 gap-3">
        {[
          ["Savaitės iš eilės", `${weekly.weekStreak}`, Flame],
          ["Pavykusios savaitės", `${weekly.keptWeeks}`, Crown],
          ["Šiandien", `+${xp.todayXp} XP`, Sparkles],
        ].map(([label, value, Icon]) => {
          const I = Icon as LucideIcon;
          return (
            <div key={label as string} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/[0.06]">
              <I className={cn("size-4", I === Flame && weekly.weekStreak > 0 ? "text-orange-400" : "text-primary")} aria-hidden />
              <p className="tabular mt-1.5 text-lg font-semibold leading-tight">{value as string}</p>
              <p className="text-[11px] text-muted-foreground">{label as string}</p>
            </div>
          );
        })}
      </section>

      <section className="rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
        <WeeklyGoalsPanel weekly={weekly} />
      </section>

      <section aria-labelledby="week-xp" className="rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
        <h2 id="week-xp" className="mb-3 text-sm font-medium">
          XP per 7 dienas
        </h2>
        <ol className="flex h-28 items-end gap-2">
          {xp.week.map((d, i) => (
            <li key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="tabular text-[10px] text-muted-foreground">{d.xp || ""}</span>
              <div
                className={cn("w-full rounded-t-[4px]", d.xp ? (i === 6 ? "bg-primary" : "bg-primary/60") : "bg-muted")}
                style={{ height: `${d.xp ? Math.max(6, (d.xp / maxWeek) * 100) : 4}%` }}
                aria-label={`${d.day}: ${d.xp} XP`}
              />
              <span className="text-[10px] text-muted-foreground">{WEEKDAY.format(new Date(`${d.day}T12:00:00Z`))}</span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="badges" className="space-y-3">
        <h2 id="badges" className="flex items-baseline justify-between text-sm font-medium">
          Ženkleliai
          <span className="tabular text-xs text-muted-foreground">
            {unlocked}/{xp.badges.length}
          </span>
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {xp.badges.map((b) => {
            const Icon = ICONS[b.icon];
            return (
              <li key={b.id} className={cn("flex flex-col gap-2 rounded-2xl p-3 ring-1", b.unlocked ? "bg-primary/10 ring-primary/30" : "bg-card ring-foreground/[0.06]")}>
                <div className="flex items-center justify-between">
                  <span className={cn("grid size-10 place-items-center rounded-xl", b.unlocked ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {!b.unlocked ? <Lock className="size-3.5 text-muted-foreground/60" aria-label="Neatrakinta" /> : null}
                </div>
                <div className="min-w-0">
                  <p className={cn("text-sm font-medium", !b.unlocked && "text-muted-foreground")}>{b.title}</p>
                  <p className="text-[11px] leading-snug text-muted-foreground">{b.description}</p>
                </div>
                {!b.unlocked ? (
                  <div className="mt-auto space-y-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary/70" style={{ width: `${(b.current / b.target) * 100}%` }} />
                    </div>
                    <p className="tabular text-[10px] text-muted-foreground">
                      {b.current}/{b.target}
                    </p>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="rules" className="rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
        <h2 id="rules" className="mb-1 text-sm font-medium">
          Kaip gauti XP
        </h2>
        <p className="mb-3 text-xs text-muted-foreground">Kiekviena kategorija skaičiuojama kartą per dieną. XP gaunate už nuoseklumą – ne už tai, kiek suvalgote ar sveriate.</p>
        <ul className="divide-y divide-border text-sm">
          {rules.map(([k, v]) => (
            <li key={k} className="flex items-center justify-between gap-3 py-2">
              <span>{k}</span>
              <span className="tabular shrink-0 font-medium text-primary">{v} XP</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Serija skaičiuojama savaitėmis: savaitė pavyksta, kai pasiekiate bent pusę savo pasirinktų savaitės tikslų. Einamoji savaitė serijos nenutraukia, o praleista diena nėra nesėkmė.</p>
      </section>
    </div>
  );
}
