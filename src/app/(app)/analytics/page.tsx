import { PageHeader } from "@/components/common/page-header";
import { AnalyticsView, ANALYTICS_RANGES } from "@/components/analytics/analytics-view";
import { getAnalytics, listWeeklyReports } from "@/server/dal/analytics";
import { isAiConfigured } from "@/server/ai";
import { lastCompletedWeek } from "@/lib/analytics";
import { toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.analytics") };

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const sp = await searchParams;
  const requested = Number(sp.range);
  const range = ANALYTICS_RANGES.some((r) => r.days === requested) ? requested : 30;
  const today = toVilniusDate();
  const [data, reports] = await Promise.all([getAnalytics(today, range), listWeeklyReports()]);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("nav.analytics")} description="Mitybos, aktyvumo, treniruočių ir atsistatymo tendencijos." />
      <AnalyticsView data={data} range={range} reports={reports} lastWeek={lastCompletedWeek(today)} aiConfigured={isAiConfigured()} />
    </div>
  );
}
