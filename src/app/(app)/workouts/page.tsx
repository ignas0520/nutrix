import { PageHeader } from "@/components/common/page-header";
import { WorkoutsHome } from "@/components/workouts/workouts-home";
import { getWorkoutsOverview } from "@/server/dal/workouts";
import { t } from "@/i18n";

export const metadata = { title: t("nav.workouts") };

export default async function WorkoutsPage() {
  const data = await getWorkoutsOverview();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("nav.workouts")} description="Šablonai, treniruočių žurnalas ir progresas." />
      <WorkoutsHome {...data} />
    </div>
  );
}
