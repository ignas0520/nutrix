import { FoodPhoto } from "@/components/nutrition/food-photo";
import { isAiConfigured } from "@/server/ai";
import { isAllowedDiaryDate, MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";
import { mealForNow } from "@/lib/meal-time";

export const metadata = { title: "Maistas iš nuotraukos" };

export default async function FoodPhotoPage({ searchParams }: PageProps<"/nutrition/photo">) {
  const sp = await searchParams;
  const today = toVilniusDate();
  const date = typeof sp.date === "string" && isAllowedDiaryDate(sp.date, today) ? sp.date : today;
  const meal = MEAL_TYPES.includes(sp.meal as MealType) ? (sp.meal as MealType) : mealForNow();
  return <FoodPhoto key={`${date}-${meal}`} date={date} initialMeal={meal} aiConfigured={isAiConfigured()} />;
}
