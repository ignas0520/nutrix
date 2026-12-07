import { Suspense } from "react";
import { PageHeader } from "@/components/common/page-header";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { IosInstallHint } from "@/components/pwa/install-guide";
import { UrlToast } from "@/components/dashboard/url-toast";
import { getDashboard } from "@/server/dal/dashboard";
import { getUserSettings, getXpSummary } from "@/server/dal/xp";
import { getStartFacts } from "@/server/dal/start";
import { startSteps } from "@/lib/start-checklist";
import { StartChecklist } from "@/components/dashboard/start-checklist";
import { ReminderBanner } from "@/components/dashboard/reminder-banner";
import { XpCard } from "@/components/xp/xp-card";
import { getWeeklyReport } from "@/server/dal/analytics";
import { lastCompletedWeek } from "@/lib/analytics";
import Link from "next/link";
import { FileText } from "lucide-react";
import { APP_TIMEZONE, toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.dashboard") };

function formatToday(): string {
  const s = new Intl.DateTimeFormat("lt-LT", { weekday: "long", month: "long", day: "numeric", timeZone: APP_TIMEZONE }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: APP_TIMEZONE }).format(new Date()));
  if (hour < 11) return "Labas rytas";
  if (hour < 18) return "Laba diena";
  return "Labas vakaras";
}

export default async function DashboardPage() {
  const today = toVilniusDate();
  const lastWeek = lastCompletedWeek(today);
  const [{ summary, displayName, isMinor }, lastReport, xp, settings, startFacts] = await Promise.all([
    getDashboard(today),
    getWeeklyReport(lastWeek.start),
    getXpSummary(today),
    getUserSettings(),
    getStartFacts(),
  ]);
  return (
    <div className="space-y-8">
      <Suspense>
        <UrlToast />
      </Suspense>
      <PageHeader eyebrow={formatToday()} title={displayName ? `${greeting()}, ${displayName}` : greeting()} />
      {!lastReport ? (
        <Link
          href="/analytics"
          className="flex items-center gap-3 rounded-2xl bg-primary/10 p-4 text-sm outline-none ring-1 ring-primary/30 transition-colors hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <FileText className="size-5 shrink-0 text-primary" aria-hidden />
          <span className="flex-1">
            <span className="block font-medium">Praėjusios savaitės ataskaita paruošta sukurti</span>
            <span className="block text-xs text-muted-foreground">Miegas, aktyvumas, treniruotės ir mityba per savaitę.</span>
          </span>
          <span className="text-primary" aria-hidden>→</span>
        </Link>
      ) : null}
      <IosInstallHint />
      <ReminderBanner
        today={today}
        settings={settings.reminders}
        state={{
          waterLogged: summary.water.entries > 0,
          morningDone: summary.checkins.morningDone,
          eveningDone: summary.checkins.eveningDone,
          workoutToday: summary.workout.status !== "none",
          reportDone: !!lastReport,
        }}
      />
      <StartChecklist steps={startSteps(startFacts)} />
      <XpCard xp={xp} />
      <DashboardView
        summary={summary}
        isMinor={isMinor}
        quickActions={
          <QuickActions
            todaySteps={summary.steps.value}
            waterTotalMl={summary.water.totalMl}
            waterEntries={summary.water.entries}
            latestWeightKg={summary.weight.latestKg}
          />
        }
      />
    </div>
  );
}
