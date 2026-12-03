import { PageHeader } from "@/components/common/page-header";
import { DateNav } from "@/components/nutrition/date-nav";
import { ActivityView } from "@/components/activity/activity-view";
import { getActivityDay } from "@/server/dal/activity";
import { isAllowedDiaryDate } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.activity") };

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const sp = await searchParams;
  const today = toVilniusDate();
  const date = typeof sp.date === "string" && isAllowedDiaryDate(sp.date, today) ? sp.date : today;
  const day = await getActivityDay(date);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("nav.activity")} description="Žingsniai, sportas ir kūno kultūra." />
      <DateNav date={date} today={today} basePath="/activity" />
      <ActivityView key={date} day={day} today={today} />
    </div>
  );
}
