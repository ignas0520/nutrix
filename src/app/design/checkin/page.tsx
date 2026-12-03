import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { CheckinView } from "@/components/checkin/checkin-view";
import { addDays, toVilniusDate } from "@/lib/date";
import { eveningInsights, morningInsights, type MorningRecord, type RecentContext } from "@/lib/checkins";
import type { CheckinDay } from "@/server/dal/checkins";

export const metadata = { title: "Apklausos peržiūra" };

/**
 * Dev-only layout check with SAMPLE data. ?state=form (empty), default
 * (morning saved), ?tab=evening. Saving needs a session.
 */
export default async function CheckinPreview({ searchParams }: PageProps<"/design/checkin">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const today = toVilniusDate();
  const filled = sp.state !== "form";
  const history: MorningRecord[] = [1, 2, 3, 4].map((i) => ({
    date: addDays(today, -i), sleepHours: 7.5 + (i % 2) * 0.5, sleepQuality: 4, energy: 4, mood: null, soreness: 2, painNotes: null, plannedWorkout: null, weightKg: null, notes: null,
  }));
  const context: RecentContext = {
    recentWorkouts: [{ date: addDays(today, -1), name: "Kojos", muscleGroups: ["legs"] }],
    yesterdayFood: { kcal: 2150, proteinG: 112, items: 9 },
    avgSteps: 8400,
    weightTrendKg: -0.3,
  };
  const morning = filled
    ? {
        date: today, sleepHours: 6, sleepQuality: 3, energy: 2, mood: "Pavargęs", soreness: 4, painNotes: null,
        plannedWorkout: "Kojos ir bėgimas", weightKg: 72.4, notes: null, aiAnalysis: null, aiGeneratedAt: null, submittedAt: `${today}T05:42:00.000Z`,
      }
    : null;
  const evening = filled && sp.tab === "evening"
    ? {
        date: today, workoutDone: false, energy: 3, nutritionRating: 4, mealSatisfaction: 4, mood: "Ramiai", painNotes: null,
        wentWell: "Daug vaikščiojau", improveTomorrow: "Anksčiau eiti miegoti", aiReflection: null, aiGeneratedAt: null, submittedAt: `${today}T19:10:00.000Z`,
      }
    : null;
  const day: CheckinDay = {
    date: today,
    morning,
    evening,
    history,
    context,
    foodToday: null,
    morningInsights: morning ? morningInsights(morning, history, context) : [],
    eveningInsights: evening ? eveningInsights(evening, morning) : [],
    isMinor: false,
    age: 31,
    aiConfigured: false,
  };
  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Dienos apklausa" />
        <CheckinView day={day} today={today} initialTab={sp.tab === "evening" ? "evening" : "morning"} />
      </div>
    </AppShell>
  );
}
