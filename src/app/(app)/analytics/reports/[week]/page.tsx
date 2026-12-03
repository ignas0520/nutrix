import { notFound } from "next/navigation";
import { ReportView } from "@/components/analytics/report-view";
import { getWeeklyReport } from "@/server/dal/analytics";
import { isoDate } from "@/lib/validation/nutrition";

export const metadata = { title: "Savaitės ataskaita" };

export default async function ReportPage({ params }: PageProps<"/analytics/reports/[week]">) {
  const { week } = await params;
  if (!isoDate.safeParse(week).success) notFound();
  const report = await getWeeklyReport(week);
  if (!report) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <ReportView report={report} />
    </div>
  );
}
