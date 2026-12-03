import { Card, CardContent } from "@/components/ui/card";
import { NutrientBar } from "@/components/common/nutrient-bar";
import { DateNav } from "@/components/nutrition/date-nav";
import { MealSection } from "@/components/nutrition/meal-section";
import { getDiaryDay } from "@/server/dal/nutrition";
import { isAllowedDiaryDate, MEAL_TYPES } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";
import { formatNumber, t } from "@/i18n";

export const metadata = { title: t("nav.nutrition") };

export default async function NutritionPage({ searchParams }: PageProps<"/nutrition">) {
  const sp = await searchParams;
  const today = toVilniusDate();
  const date = typeof sp.date === "string" && isAllowedDiaryDate(sp.date, today) ? sp.date : today;
  const day = await getDiaryDay(date);

  return (
    <div className="space-y-5">
      <DateNav date={date} today={today} />
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Iš viso</span>
            <span className="tabular text-2xl font-semibold">
              {formatNumber(day.totals.kcal)} <span className="text-sm font-normal text-muted-foreground">kcal</span>
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <NutrientBar label={t("nutrients.protein")} value={day.totals.protein} unit="g" color="protein" />
            <NutrientBar label={t("nutrients.carbs")} value={day.totals.carbs} unit="g" color="carbs" />
            <NutrientBar label={t("nutrients.fat")} value={day.totals.fat} unit="g" color="fat" />
            <NutrientBar label={t("nutrients.fiber")} value={day.totals.fiber} unit="g" color="fiber" incomplete={!day.totals.fiberComplete} />
          </div>
        </CardContent>
      </Card>
      {MEAL_TYPES.map((type) => (
        <MealSection key={type} meal={day.meals[type]} date={date} />
      ))}
    </div>
  );
}
