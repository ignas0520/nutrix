import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { DateNav } from "@/components/nutrition/date-nav";
import { MealSection } from "@/components/nutrition/meal-section";
import { AddFood } from "@/components/nutrition/add-food";
import { RecipeEditor } from "@/components/nutrition/recipe-editor";
import { nutrientsForGrams, roundNutrients, sumNutrients, type Per100g } from "@/lib/calc/nutrition";
import { toVilniusDate } from "@/lib/date";
import type { DiaryItem, DiaryMeal, FoodItem } from "@/server/dal/nutrition";

export const metadata = { title: "Mitybos peržiūra" };

const food = (id: string, name: string, per100: Per100g, preparation: FoodItem["preparation"] = "na", brand: string | null = null, isOwn = false): FoodItem => ({
  id, name, brand, barcode: null, preparation, per100, source: "seed", isOwn, isEstimate: false,
});
const oats = food("00000000-0000-4000-8000-000000000001", "Avižiniai dribsniai", { kcal: 379, protein: 13.2, carbs: 67.7, fat: 6.5, fiber: 10.1 }, "raw");
const yog = food("00000000-0000-4000-8000-000000000002", "Graikiškas jogurtas 2 %", { kcal: 73, protein: 9.9, carbs: 3.9, fat: 2, fiber: 0 }, "na", "Dvaro", true);
const rice = food("00000000-0000-4000-8000-000000000003", "Ryžiai, balti", { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: 0.4 }, "cooked");
const chicken = food("00000000-0000-4000-8000-000000000004", "Vištienos krūtinėlė", { kcal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0 }, "cooked");

const item = (id: string, f: FoodItem, grams: number, isEstimate = false): DiaryItem => ({
  id, name: f.name + (f.preparation === "cooked" ? " (po gaminimo)" : f.preparation === "raw" ? " (prieš gaminant)" : ""),
  grams, per100: f.per100, nutrients: roundNutrients(nutrientsForGrams(f.per100, grams)), isEstimate, foodId: f.id, recipeId: null,
});
const meal = (type: DiaryMeal["type"], items: DiaryItem[]): DiaryMeal => ({
  id: items.length ? `00000000-0000-4000-9000-00000000000${type.length}` : null, type, items,
  totals: roundNutrients(sumNutrients(items.map((i) => nutrientsForGrams(i.per100, i.grams)))),
});

/** Dev-only layout check with SAMPLE data. Actions need a session and will not save here. */
export default async function NutritionPreview({ searchParams }: PageProps<"/design/nutrition">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const today = toVilniusDate();
  const view = sp.view;
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Mityba" />
        {view === "add" ? (
          <AddFood date={today} initialMeal="lunch" favorites={[yog]} recent={[chicken, rice, oats, yog]} savedMeals={[{ id: "00000000-0000-4000-8000-0000000000aa", name: "Įprasti pusryčiai", mealType: "breakfast", itemCount: 2, itemNames: ["Avižiniai dribsniai", "Graikiškas jogurtas 2 %"], totals: roundNutrients(sumNutrients([nutrientsForGrams(oats.per100, 80), nutrientsForGrams(yog.per100, 150)])), items: [{ index: 0, name: oats.name, grams: 80, per100: oats.per100, current: true, source: "USDA FoodData Central", isEstimate: false }, { index: 1, name: yog.name, grams: 150, per100: yog.per100, current: true, source: "Mano produktas", isEstimate: false }] }]} recipes={[]} favoriteIds={[yog.id]} />
        ) : view === "recipe" ? (
          <RecipeEditor recipe={{ id: "00000000-0000-4000-8000-0000000000bb", name: "Vištiena su ryžiais", servings: 3, cookedWeightG: 1050, instructions: null, ingredients: [{ food: chicken, grams: 450 }, { food: rice, grams: 600 }] }} />
        ) : (
          <div className="space-y-5">
            <DateNav date={today} today={today} basePath="/design/nutrition" />
            <MealSection date={today} meal={meal("breakfast", [item("00000000-0000-4000-8000-0000000000c1", oats, 80), item("00000000-0000-4000-8000-0000000000c2", yog, 150)])} />
            <MealSection date={today} meal={meal("lunch", [item("00000000-0000-4000-8000-0000000000c3", rice, 200), item("00000000-0000-4000-8000-0000000000c4", chicken, 150, true)])} />
            <MealSection date={today} meal={meal("dinner", [])} />
          </div>
        )}
      </div>
    </AppShell>
  );
}
