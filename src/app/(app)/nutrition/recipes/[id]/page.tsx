import { notFound } from "next/navigation";
import { RecipeEditor } from "@/components/nutrition/recipe-editor";
import { getRecipe } from "@/server/dal/nutrition";
import { uuid } from "@/lib/validation/nutrition";

export const metadata = { title: "Receptas" };

export default async function EditRecipePage({ params }: PageProps<"/nutrition/recipes/[id]">) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const recipe = await getRecipe(id);
  if (!recipe) notFound();
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{recipe.name}</h2>
      <RecipeEditor
        recipe={{
          id: recipe.id,
          name: recipe.name,
          servings: recipe.servings,
          cookedWeightG: recipe.cookedWeightG,
          instructions: recipe.instructions,
          ingredients: recipe.ingredients.map((i) => ({ food: i.food, grams: i.grams })),
        }}
      />
    </div>
  );
}
