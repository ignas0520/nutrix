import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { XpCard } from "@/components/xp/xp-card";
import { AchievementsView } from "@/components/xp/achievements-view";
import { addDays, toVilniusDate } from "@/lib/date";
import { buildXpSummary, emptyDay, type DayActivity } from "@/lib/xp";
import { DEFAULT_GOALS, buildWeeklyGoals } from "@/lib/goals";

export const metadata = { title: "Pasiekimų peržiūra" };

/** Dev-only: XP card + achievements with SAMPLE days (?state=new for a brand-new user, ?missed=1 for a streak at risk). */
export default async function AchievementsPreview({ searchParams }: PageProps<"/design/achievements">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state, missed } = await searchParams;
  const today = toVilniusDate();
  const days: DayActivity[] =
    state === "new"
      ? []
      : Array.from({ length: 24 }, (_, i) => {
          const day = addDays(today, -i - (missed ? 1 : 0));
          return { ...emptyDay(day), meals: 2 + (i % 3), water: i % 4 !== 1, steps: i % 2 === 0, workouts: i % 3 === 0 ? 1 : 0, morning: i % 2 === 0, evening: i % 5 === 0, weighIn: i % 7 === 0 };
        }).map((d, i) => (i === 0 && !missed ? { ...d, meals: 2, water: true, steps: false, workouts: 0, morning: true, evening: false } : d));
  const weekly = buildWeeklyGoals(
    { ...DEFAULT_GOALS, steps: { on: true, days: 4, steps: 7000 } },
    days.map((d) => ({ day: d.day, workouts: d.workouts, steps: d.steps ? 8200 : null, checkin: d.morning || d.evening, food: d.meals > 0, templateIds: [] })),
    today,
  );
  const xp = { ...buildXpSummary(days, { today, isMinor: false, scannedFoods: 6, keptWeeks: weekly.keptWeeks }), weekly };
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Pasiekimai" />
        <XpCard xp={xp} />
        <AchievementsView xp={xp} isMinor={false} />
      </div>
    </AppShell>
  );
}
