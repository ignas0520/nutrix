import { PageHeader } from "@/components/common/page-header";
import { ProgressView } from "@/components/progress/progress-view";
import { getBodyProgress } from "@/server/dal/body";
import { toVilniusDate } from "@/lib/date";
import { t } from "@/i18n";

export const metadata = { title: t("nav.progress") };

export default async function ProgressPage() {
  const data = await getBodyProgress();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("nav.progress")} description="Svoris, apimtys ir nuotraukos laikui bėgant." />
      <ProgressView data={data} today={toVilniusDate()} />
    </div>
  );
}
