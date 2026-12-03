import { AddFood } from "@/components/nutrition/add-food";
import { getFavoriteFoods, getFavoriteIds, getRecentFoods, getRecipes, getSavedMeals } from "@/server/dal/nutrition";
import { isAllowedDiaryDate, MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";
import { toVilniusDate } from "@/lib/date";
import { mealForNow } from "@/lib/meal-time";

export const metadata = { title: "Pridėti maistą" };

export default async function AddFoodPage({ searchParams }: PageProps<"/nutrition/add">) {
  const sp = await searchParams;
  const today = toVilniusDate();
  const date = typeof sp.date === "string" && isAllowedDiaryDate(sp.date, today) ? sp.date : today;
  const meal = MEAL_TYPES.includes(sp.meal as MealType) ? (sp.meal as MealType) : mealForNow();
  const [favorites, recent, savedMeals, recipes, favIds] = await Promise.all([
    getFavoriteFoods(),
    getRecentFoods(),
    getSavedMeals(),
    getRecipes(),
    getFavoriteIds(),
  ]);
  return (
    <AddFood
      key={`${date}-${meal}`}
      date={date}
      initialMeal={meal}
      favorites={favorites}
      recent={recent}
      savedMeals={savedMeals}
      recipes={recipes}
      favoriteIds={[...favIds]}
    />
  );
}
