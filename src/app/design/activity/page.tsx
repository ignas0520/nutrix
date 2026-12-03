import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { ActivityView } from "@/components/activity/activity-view";
import { summarizeActivity } from "@/lib/calc/activity";
import { activityMinutes, buildEnergyOverview } from "@/lib/energy-overview";
import { agePolicy } from "@/lib/safety/age";
import { addDays, toVilniusDate } from "@/lib/date";
import type { ActivityDay, ActivityEntry } from "@/server/dal/activity";

export const metadata = { title: "Aktyvumo peržiūra" };

/** Dev-only layout check with SAMPLE data (?teen=1 for an under-18 user). Saving needs a session. */
export default async function ActivityPreview({ searchParams }: PageProps<"/design/activity">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const teen = sp.teen === "1";
  const today = toVilniusDate();
  const policy = agePolicy(teen ? "2010-04-01" : "1995-04-01", today);
  const activities: ActivityEntry[] = teen
    ? [{ id: "00000000-0000-4000-8000-0000000000a1", type: "pe_class", customName: null, durationMin: 45, intensity: "moderate", isPeClass: true, stepsIncluded: true, notes: null, workoutId: null }]
    : [
        { id: "00000000-0000-4000-8000-0000000000a2", type: "running", customName: null, durationMin: 30, intensity: "vigorous", isPeClass: false, stepsIncluded: true, notes: "Parkas, 5 km", workoutId: null },
        { id: "00000000-0000-4000-8000-0000000000a3", type: "walking", customName: null, durationMin: 25, intensity: "light", isPeClass: false, stepsIncluded: null, notes: null, workoutId: null },
      ];
  const steps = 12480;
  const summary = summarizeActivity({ steps, baselineSteps: 6000, weightKg: 70, activities });
  const history = Array.from({ length: 14 }, (_, i) => ({
    date: addDays(today, i - 13),
    steps: i === 4 || i === 9 ? null : [5200, 7800, 6400, 9100, 0, 11200, 4300, 8800, 10400, 0, 6900, 7300, 9800, steps][i]!,
  }));
  const day: ActivityDay = {
    date: today,
    steps,
    baselineSteps: 6000,
    baselineFromProfile: true,
    activities,
    summary,
    energy: buildEnergyOverview({
      policy,
      weightKg: teen ? 58 : 70,
      heightCm: teen ? 170 : 178,
      sex: "male",
      activityLevel: "light",
      activity: summary,
      todayMinutes: activityMinutes(activities),
      week: { mvpaMinutes: teen ? 45 : 175, daysWithSteps: 6, avgSteps: 8200 },
      intakeKcal: 1640,
    }),
    history,
    isMinor: teen,
    age: policy.age,
    hasWeight: true,
  };
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Aktyvumas" />
        <ActivityView day={day} today={today} />
      </div>
    </AppShell>
  );
}
