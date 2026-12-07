import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { StartChecklist } from "@/components/dashboard/start-checklist";
import { startSteps } from "@/lib/start-checklist";
import { buildDashboardSummary, type DashboardInput } from "@/lib/dashboard";
import { agePolicy } from "@/lib/safety/age";
import { toVilniusDate } from "@/lib/date";

export const metadata = { title: "Pradžios peržiūra" };

/**
 * Dev-only layout check for the dashboard, using SAMPLE rows run through the
 * real aggregation. ?state=empty shows a brand-new account; ?teen=1 a minor.
 * Quick actions are shown for layout only: without a session, saving redirects to login.
 */
export default async function DashboardPreview({ searchParams }: PageProps<"/design/dashboard">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const today = toVilniusDate();
  const teen = sp.teen === "1";
  const base: DashboardInput = {
    today,
    policy: agePolicy(teen ? "2010-04-01" : "1995-04-01", today),
    profile: { avgDailySteps: 6000, activityLevel: "light" },
    mealItems: [],
    waterMl: [],
    steps: null,
    activities: [],
    workouts: [],
    weights: [],
    morning: null,
    eveningDone: false,
    goals: null,
  };
  const sample: DashboardInput = {
    ...base,
    mealItems: [
      { mealType: "breakfast", grams: 80, kcal100: 379, protein100: 13.2, carbs100: 67.7, fat100: 6.5, fiber100: 10.1, isEstimate: false },
      { mealType: "breakfast", grams: 150, kcal100: 73, protein100: 9.9, carbs100: 3.9, fat100: 2, fiber100: 0, isEstimate: false },
      { mealType: "lunch", grams: 200, kcal100: 158, protein100: 5.8, carbs100: 31, fat100: 0.9, fiber100: 1.8, isEstimate: false },
      { mealType: "lunch", grams: 150, kcal100: 165, protein100: 31, carbs100: 0, fat100: 3.6, fiber100: 0, isEstimate: true },
    ],
    waterMl: [500, 330, 250],
    steps: 11240,
    activities: [
      { id: "a1", type: "pe_class", customName: null, durationMin: 45, intensity: "moderate", isPeClass: true, stepsIncluded: true, workoutId: null },
      { id: "a2", type: "walking", customName: null, durationMin: 25, intensity: "light", isPeClass: false, stepsIncluded: null, workoutId: null },
    ],
    weights: [
      { date: "2026-11-24", weightKg: 72.6 },
      { date: "2026-11-26", weightKg: 72.2 },
      { date: today, weightKg: 72.4 },
    ],
    morning: { sleepHours: 7.5, sleepQuality: 4, energy: 3, soreness: 2, painNotes: null, plannedWorkout: "Kojos" },
    goals: { kcal: 2400, proteinG: 120, fiberG: 30, waterMl: 2500, steps: 10000 },
  };
  const empty = sp.state === "empty";
  const summary = buildDashboardSummary(empty ? base : sample);
  return (
    <AppShell>
      <div className="space-y-8">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Laba diena, Testas" />
        <StartChecklist steps={startSteps({ hasGoals: !empty, hasFood: !empty, hasScan: false, hasWater: !empty, hasCheckin: false, hasWorkout: false })} />
        <DashboardView summary={summary} isMinor={teen} quickActions={<QuickActions todaySteps={summary.steps.value} waterTotalMl={summary.water.totalMl} waterEntries={summary.water.entries} latestWeightKg={summary.weight.latestKg} />} />
      </div>
    </AppShell>
  );
}
