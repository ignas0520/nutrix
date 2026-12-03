import { PageHeader } from "@/components/common/page-header";
import { ScannerView } from "@/components/scanner/scanner-view";
import { getRecentScans } from "@/server/dal/nutrition";
import { toVilniusDate } from "@/lib/date";
import type { MealType } from "@/lib/validation/nutrition";
import { t } from "@/i18n";

export const metadata = { title: t("nav.scanner") };

function mealForNow(): MealType {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Vilnius" }).format(new Date()));
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h < 21) return "dinner";
  return "snack";
}

export default async function ScannerPage() {
  const recent = await getRecentScans();
  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.scanner")} description="Nuskenuokite produkto brūkšninį kodą ir įrašykite į dienoraštį." />
      <ScannerView today={toVilniusDate()} defaultMeal={mealForNow()} recentScans={recent} />
    </div>
  );
}
