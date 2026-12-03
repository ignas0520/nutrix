import { PageHeader } from "@/components/common/page-header";
import { SettingsForm } from "@/components/profile/settings-form";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { InstallCard } from "@/components/pwa/install-guide";
import { getProfile, toFormValues } from "@/server/dal/profile";
import { getUserSettings } from "@/server/dal/xp";
import { ReminderSettingsForm } from "@/components/settings/reminder-settings";
import { toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.settings") };

export default async function SettingsPage() {
  const [data, settings] = await Promise.all([getProfile(), getUserSettings()]);
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title={t("nav.settings")} description="Profilis, kūno duomenys, aktyvumas ir mitybos pasirinkimai." />
      <SettingsForm initial={toFormValues(data)} today={toVilniusDate()} />
      <ReminderSettingsForm initial={settings.reminders} />
      <InstallCard />
      <section aria-labelledby="sec-account" className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <h2 id="sec-account" className="text-base font-semibold">
          Paskyra
        </h2>
        <p className="text-sm text-muted-foreground">
          Prisijungta kaip <span className="text-foreground">{data.email}</span>
        </p>
        <p className="text-xs text-muted-foreground">
          Svorio pakeitimas čia įrašomas kaip šiandienos svėrimas. Svorio istoriją matysite skiltyje „Kūno progresas“.
        </p>
        <SignOutButton className="-mx-3" />
      </section>
    </div>
  );
}
