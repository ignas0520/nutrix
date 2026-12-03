import { RecipeEditor } from "@/components/nutrition/recipe-editor";

export const metadata = { title: "Naujas receptas" };

export default function NewRecipePage() {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Naujas receptas</h2>
      <RecipeEditor />
    </div>
  );
}
