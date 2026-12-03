import { PageHeader } from "@/components/common/page-header";
import { AchievementsView } from "@/components/xp/achievements-view";
import { getXpSummary } from "@/server/dal/xp";
import { getProfile } from "@/server/dal/profile";
import { agePolicy } from "@/lib/safety/age";
import { toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.achievements") };

export default async function AchievementsPage() {
  const today = toVilniusDate();
  const [xp, { profile }] = await Promise.all([getXpSummary(today), getProfile()]);
  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.achievements")} description="Lygiai, serijos ir ženkleliai už nuoseklumą." />
      <AchievementsView xp={xp} isMinor={agePolicy(profile.date_of_birth, today).group !== "adult"} />
    </div>
  );
}
