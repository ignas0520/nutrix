import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { AnalyticsView } from "@/components/analytics/analytics-view";
import { ReportView } from "@/components/analytics/report-view";
import { buildDays, fallbackReportText, lastCompletedWeek, summarize, weekHighlights, weightTrend, type RawDay } from "@/lib/analytics";
import { addDays, toVilniusDate } from "@/lib/date";

export const metadata = { title: "Analitikos peržiūra" };

/** Dev-only layout check with SAMPLE data (?view=report for a report page). */
export default async function AnalyticsPreview({ searchParams }: PageProps<"/design/analytics">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const today = toVilniusDate();
  const from = addDays(today, -59);
  const raw: RawDay[] = [];
  for (let i = 0; i < 60; i++) {
    const date = addDays(from, i);
    const k = [0.9, 1.1, 1, 0.8, 1.2, 1, 0.95][i % 7]!;
    if (i % 5 !== 2) raw.push({ date, kcal: 2100 * k, protein: 95 * k, fiber: 22 * k, foodItems: 7 });
    if (i % 6 !== 0) raw.push({ date, steps: Math.round(8000 * k) });
    if (i % 7 === 1) raw.push({ date, activeMinutes: 45, mvpaMinutes: 45, peMinutes: 45 });
    if (i % 3 === 0) raw.push({ date, workouts: 1, volumeKg: 5200 * k });
    if (i % 4 !== 3) raw.push({ date, sleepHours: 7.2 * k, energy: Math.min(5, Math.round(3.5 * k)), sleepQuality: 4, soreness: 2 });
    if (i % 2 === 0) raw.push({ date, weightKg: Math.round((73 - i * 0.02 + (k - 1) * 3) * 10) / 10 });
  }
  const range = 30;
  const curFrom = addDays(today, -(range - 1));
  const all = buildDays(raw, from, today);
  const cur = all.filter((d) => d.date >= curFrom);
  const prev = all.filter((d) => d.date < curFrom && d.date >= addDays(curFrom, -range));
  const lw = lastCompletedWeek(today);
  const week = summarize(all.filter((d) => d.date >= lw.start && d.date <= lw.end));
  const prevWeek = summarize(all.filter((d) => d.date >= addDays(lw.start, -7) && d.date < lw.start));
  const highlights = weekHighlights(week, prevWeek);

  return (
    <AppShell>
      {sp.view === "report" ? (
        <div className="mx-auto max-w-3xl">
          <ReportView
            report={{
              id: "x",
              weekStart: lw.start,
              reportMd: fallbackReportText(highlights),
              model: null,
              createdAt: `${today}T08:00:00.000Z`,
              metrics: { cur: week, prev: prevWeek, highlights, exerciseProgress: ["Spaudimas gulint: 50 kg × 6/6 → 50 kg × 7/6 (progresas)", "Pritūpimai su štanga: 70 kg × 5/5 → 70 kg × 5/5 (be pokyčio)"], weightTrendKg: -0.2 },
            }}
          />
        </div>
      ) : (
        <div className="mx-auto max-w-5xl space-y-6">
          <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Analitika" />
          <AnalyticsView
            data={{ from: curFrom, to: today, days: cur, summary: summarize(cur), previous: summarize(prev), weight: weightTrend(all).filter((p) => p.date >= curFrom) }}
            range={range}
            reports={[]}
            lastWeek={lw}
            aiConfigured={false}
          />
        </div>
      )}
    </AppShell>
  );
}
