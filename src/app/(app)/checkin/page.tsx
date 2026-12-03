import { PageHeader } from "@/components/common/page-header";
import { DateNav } from "@/components/nutrition/date-nav";
import { CheckinView } from "@/components/checkin/checkin-view";
import { WellbeingTrend } from "@/components/checkin/wellbeing-trend";
import { getCheckinDay } from "@/server/dal/checkins";
import { isAllowedDiaryDate } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";

export const metadata = { title: "Dienos apklausa" };

function defaultTab(): "morning" | "evening" {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Vilnius" }).format(new Date()));
  return h >= 17 ? "evening" : "morning";
}

export default async function CheckinPage({ searchParams }: PageProps<"/checkin">) {
  const sp = await searchParams;
  const today = toVilniusDate();
  const date = typeof sp.date === "string" && isAllowedDiaryDate(sp.date, today) ? sp.date : today;
  const tab = sp.tab === "evening" || sp.tab === "morning" ? sp.tab : date === today ? defaultTab() : "morning";
  const day = await getCheckinDay(date);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Dienos apklausa" description="Rytinė ir vakarinė savijauta, miegas ir atsistatymas." />
      <DateNav date={date} today={today} basePath="/checkin" />
      <CheckinView key={`${date}-${tab}`} day={day} today={today} initialTab={tab} />
      <WellbeingTrend date={date} records={day.morning ? [day.morning, ...day.history] : day.history} />
    </div>
  );
}
