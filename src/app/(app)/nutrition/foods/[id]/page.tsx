import { notFound } from "next/navigation";
import { FoodForm } from "@/components/nutrition/food-form";
import { getFood } from "@/server/dal/nutrition";
import { uuid } from "@/lib/validation/nutrition";

export const metadata = { title: "Produktas" };

const s = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export default async function EditFoodPage({ params }: PageProps<"/nutrition/foods/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const food = await getFood(id);
  if (!food || !food.isOwn) notFound(); // shared catalogue foods are read-only
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Redaguoti produktą</h2>
      <p className="text-sm text-muted-foreground">Pakeitimai netaikomi jau įrašytiems dienoraščio įrašams.</p>
      <FoodForm
        foodId={food.id}
        returnTo="/nutrition/foods"
        initial={{
          name: food.name,
          brand: food.brand ?? "",
          barcode: food.barcode ?? "",
          preparation: food.preparation,
          kcal: s(food.per100.kcal),
          protein: s(food.per100.protein),
          carbs: s(food.per100.carbs),
          fat: s(food.per100.fat),
          fiber: s(food.per100.fiber),
        }}
      />
    </div>
  );
}
