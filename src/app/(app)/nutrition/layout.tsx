import { PageHeader } from "@/components/common/page-header";
import { NutritionNav } from "@/components/nutrition/nutrition-nav";
import { t } from "@/i18n";

export default function NutritionLayout({ children }: LayoutProps<"/nutrition">) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("nav.nutrition")} />
      <NutritionNav />
      {children}
    </div>
  );
}
