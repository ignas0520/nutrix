"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Bookmark, Camera, Clock, Loader2, Plus, ScanBarcode, Search, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/auth/form-parts";
import { EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { nutrientsForGrams } from "@/lib/calc/nutrition";
import { recipeServings } from "@/lib/calc/recipe";
import { PREPARATION_LABELS } from "@/lib/food-search";
import { MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";
import type { FoodItem, RecipeSummary, SavedMeal } from "@/server/dal/nutrition";
import { addFoodToMeal, deleteSavedMeal, logRecipe } from "@/server/actions/nutrition";
import { SavedMealDialog } from "./saved-meal-dialog";
import { FoodList, NoResults, SearchBox, useFoodSearch } from "./food-search";
import { useAction } from "./meal-section";
import { confirmDialog } from "@/components/common/confirm-dialog";
import { toast } from "sonner";
import { defaultGrams } from "@/lib/portions";
import { PortionPicker, showLogged } from "./portion-picker";

type Tab = "search" | "favorites" | "recent" | "meals" | "recipes";
const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export function AddFood({
  date,
  initialMeal,
  favorites,
  recent,
  savedMeals,
  recipes,
  favoriteIds: initialFavIds,
}: {
  date: string;
  initialMeal: MealType;
  favorites: FoodItem[];
  recent: FoodItem[];
  savedMeals: SavedMeal[];
  recipes: RecipeSummary[];
  favoriteIds: string[];
}) {
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [tab, setTab] = useState<Tab>(recent.length > 0 ? "recent" : "search");
  const [picked, setPicked] = useState<FoodItem | null>(null);
  const [pickedRecipe, setPickedRecipe] = useState<RecipeSummary | null>(null);
  const [pickedSaved, setPickedSaved] = useState<SavedMeal | null>(null);
  const [favIds, setFavIds] = useState(() => new Set(initialFavIds));
  const search = useFoodSearch();
  const { pending, run } = useAction();

  const onFav = (id: string, fav: boolean) =>
    setFavIds((s) => {
      const next = new Set(s);
      if (fav) next.add(id);
      else next.delete(id);
      return next;
    });

  const createHref = `/nutrition/foods/new?return=${encodeURIComponent(`/nutrition/add?date=${date}&meal=${meal}`)}`;
  const tabs: Array<{ id: Tab; label: string; icon: typeof Search }> = [
    { id: "search", label: "Paieška", icon: Search },
    { id: "recent", label: "Naujausi", icon: Clock },
    { id: "favorites", label: "Mėgstami", icon: Star },
    { id: "meals", label: "Valgiai", icon: Bookmark },
    { id: "recipes", label: "Receptai", icon: BookOpen },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Link
          href={`/nutrition?date=${date}`}
          className="grid size-11 place-items-center rounded-xl bg-card ring-1 ring-foreground/[0.06] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label="Grįžti į dienoraštį"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <p className="font-semibold">Pridėti maistą</p>
          <p className="tabular text-xs text-muted-foreground">{date}</p>
        </div>
      </div>

      <fieldset>
        <legend className="sr-only">Valgymas</legend>
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-card p-1.5 ring-1 ring-foreground/[0.06]">
          {MEAL_TYPES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={meal === m}
              onClick={() => setMeal(m)}
              className={cn(
                "h-10 rounded-xl text-xs font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
                meal === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {MEAL_LABELS[m]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-2">
        <Link
          href={`/nutrition/photo?date=${date}&meal=${meal}`}
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-card text-sm font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Camera className="size-4 text-primary" aria-hidden />
          Iš nuotraukos
        </Link>
        <Link
          href="/scanner"
          className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-card text-sm font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ScanBarcode className="size-4 text-primary" aria-hidden />
          Skenuoti kodą
        </Link>
      </div>

      <div role="tablist" aria-label="Šaltinis" className="grid grid-cols-5 gap-1 sm:flex">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex h-10 items-center justify-center gap-1.5 rounded-full px-1 text-[13px] outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-3.5 sm:text-sm",
              tab === t.id ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="hidden size-4 sm:block" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06] sm:p-3" role="tabpanel">
        {tab === "search" ? (
          <div className="space-y-2">
            <div className="p-1">
              <SearchBox value={search.query} onChange={search.setQuery} pending={search.pending} autoFocus />
            </div>
            {search.results === null ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">Įveskite bent 2 raides.</p>
            ) : search.results.length === 0 && !search.pending ? (
              <NoResults query={search.query.trim()} createHref={createHref} />
            ) : (
              <FoodList foods={search.results} onPick={setPicked} favoriteIds={favIds} onFavoriteChange={onFav} />
            )}
          </div>
        ) : tab === "recent" ? (
          recent.length ? (
            <FoodList foods={recent} onPick={setPicked} favoriteIds={favIds} onFavoriteChange={onFav} />
          ) : (
            <EmptyState icon={Clock} title="Dar nieko neįrašėte" body="Čia matysite neseniai valgytus produktus." />
          )
        ) : tab === "favorites" ? (
          favorites.length ? (
            <FoodList foods={favorites} onPick={setPicked} favoriteIds={favIds} onFavoriteChange={onFav} />
          ) : (
            <EmptyState icon={Star} title="Mėgstamų produktų nėra" body="Paspauskite žvaigždutę prie produkto, kad jis atsirastų čia." />
          )
        ) : tab === "meals" ? (
          savedMeals.length ? (
            <ul className="divide-y divide-border">
              {savedMeals.map((m) => (
                <li key={m.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => setPickedSaved(m)}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{m.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{m.itemNames.join(", ")}</span>
                    </span>
                    <span className="tabular shrink-0 text-sm">{formatNumber(m.totals.kcal)} kcal</span>
                    <Plus className="size-4 shrink-0 text-primary" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`Ištrinti išsaugotą valgį: ${m.name}`}
                    disabled={pending}
                    onClick={async () => {
                      if (await confirmDialog({ title: `Ištrinti „${m.name}“?`, body: "Dienoraščio įrašai liks.", confirmLabel: "Ištrinti", destructive: true })) run(() => deleteSavedMeal(m.id));
                    }}
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Bookmark} title="Išsaugotų valgių nėra" body="Dienoraštyje paspauskite „⋯“ prie valgio ir pasirinkite „Išsaugoti kaip valgį“." />
          )
        ) : recipes.length ? (
          <ul className="divide-y divide-border">
            {recipes.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setPickedRecipe(r)}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatNumber(r.servings)} porc. · {formatNumber(Math.round(r.nutrition.perServing.kcal))} kcal / porc.
                    </span>
                  </span>
                  <Plus className="size-4 shrink-0 text-primary" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={BookOpen}
            title="Receptų nėra"
            action={
              <Link href="/nutrition/recipes/new" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                Sukurti receptą
              </Link>
            }
          />
        )}
      </div>

      <QuantityDialog food={picked} meal={meal} date={date} onClose={() => setPicked(null)} />
      <RecipeDialog recipe={pickedRecipe} meal={meal} date={date} onClose={() => setPickedRecipe(null)} />
      <SavedMealDialog meal={pickedSaved} mealType={meal} date={date} onClose={() => setPickedSaved(null)} />
    </div>
  );
}



function QuantityDialog({ food, meal, date, onClose }: { food: FoodItem | null; meal: MealType; date: string; onClose: () => void }) {
  return (
    <Dialog open={food !== null} onOpenChange={(o) => !o && onClose()}>
      {/* No auto-focus: on phones it would open the keyboard over the one-tap portion buttons. */}
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm" onOpenAutoFocus={(e) => e.preventDefault()}>
        {food ? <QuantityForm key={food.id} food={food} meal={meal} date={date} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function QuantityForm({ food, meal, date, onClose }: { food: FoodItem; meal: MealType; date: string; onClose: () => void }) {
  const [grams, setGrams] = useState(() => defaultGrams(food.lastGrams));
  const [error, setError] = useState<string | undefined>();
  const [pending, start] = useTransition();
  const g = Number(grams.replace(",", "."));
  const p = Number.isFinite(g) && g > 0 ? nutrientsForGrams(food.per100, g) : null;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{food.name}</DialogTitle>
        <DialogDescription>
          {[food.brand, PREPARATION_LABELS[food.preparation]].filter(Boolean).join(" · ") || "100 g vertės"}
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!p || g > 5000) {
            setError("Kiekis turi būti tarp 1 ir 5000 g.");
            return;
          }
          setError(undefined);
          start(async () => {
            let res: Awaited<ReturnType<typeof addFoodToMeal>>;
            try {
              res = await addFoodToMeal({ date, mealType: meal, foodId: food.id, grams });
            } catch {
              toast.error("Nėra ryšio. Bandykite dar kartą.");
              return;
            }
            if (res.status === "error") {
              toast.error(res.message ?? "Nepavyko.");
              return;
            }
            showLogged(res.data, res.message);
            onClose();
          });
        }}
      >
        {/* No autofocus: the portion buttons cover most cases without opening the keyboard. */}
        <Field label="Kiekis (g)" name="grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} error={error} />
        <PortionPicker grams={grams} onChange={setGrams} lastGrams={food.lastGrams} />
        <dl className="tabular grid grid-cols-4 gap-2 rounded-2xl bg-muted p-3 text-center" aria-live="polite">
          {[
            ["kcal", p ? formatNumber(Math.round(p.kcal)) : "—"],
            ["Baltymai", p ? `${r1(p.protein)} g` : "—"],
            ["Angliav.", p ? `${r1(p.carbs)} g` : "—"],
            ["Riebalai", p ? `${r1(p.fat)} g` : "—"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11px] text-muted-foreground">{k}</dt>
              <dd className="text-sm font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Pridėti į: {MEAL_LABELS[meal]}
        </Button>
      </form>
    </>
  );
}

function RecipeDialog({ recipe, meal, date, onClose }: { recipe: RecipeSummary | null; meal: MealType; date: string; onClose: () => void }) {
  const [servings, setServings] = useState("1");
  const { pending, run } = useAction();
  const s = Number(servings.replace(",", "."));
  const p = recipe && Number.isFinite(s) && s > 0 ? recipeServings(recipe.nutrition, s) : null;
  return (
    <Dialog open={recipe !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        {recipe ? (
          <>
            <DialogHeader>
              <DialogTitle>{recipe.name}</DialogTitle>
              <DialogDescription>
                Receptas {formatNumber(recipe.servings)} porcijoms
                {recipe.cookedWeightG ? ` (${formatNumber(recipe.cookedWeightG)} g pagaminto patiekalo)` : ""}.
              </DialogDescription>
            </DialogHeader>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => logRecipe({ recipeId: recipe.id, date, mealType: meal, servings }), onClose);
              }}
            >
              <Field label="Porcijos" name="servings" inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} autoFocus />
              <p className="tabular text-sm text-muted-foreground" aria-live="polite">
                {p
                  ? `${formatNumber(Math.round(p.kcal))} kcal · B ${r1(p.protein)} g · A ${r1(p.carbs)} g · R ${r1(p.fat)} g`
                  : "Įveskite porcijų skaičių."}
              </p>
              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Pridėti į: {MEAL_LABELS[meal]}
              </Button>
            </form>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
