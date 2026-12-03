import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { getRecipes } from "@/server/dal/nutrition";
import { formatNumber } from "@/i18n";

export const metadata = { title: "Receptai" };

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export default async function RecipesPage() {
  const recipes = await getRecipes();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Receptus galite įrašyti į dienoraštį porcijomis.</p>
        <Link
          href="/nutrition/recipes/new"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Plus className="size-4" aria-hidden />
          Naujas
        </Link>
      </div>
      {recipes.length === 0 ? (
        <EmptyState icon={BookOpen} title="Receptų dar nėra" body="Sukurkite receptą iš ingredientų – NUTRIX apskaičiuos vienos porcijos vertę." />
      ) : (
        <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
          {recipes.map((r) => (
            <li key={r.id}>
              <Link
                href={`/nutrition/recipes/${r.id}`}
                className="flex items-center gap-3 rounded-xl px-3 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{r.name}</span>
                  <span className="tabular block text-xs text-muted-foreground">
                    {r.ingredients.length} ingr. · {formatNumber(r.servings)} porc. · 1 porc.: B {r1(r.nutrition.perServing.protein)} · A{" "}
                    {r1(r.nutrition.perServing.carbs)} · R {r1(r.nutrition.perServing.fat)}
                  </span>
                </span>
                <span className="tabular shrink-0 text-sm">{formatNumber(Math.round(r.nutrition.perServing.kcal))} kcal</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
