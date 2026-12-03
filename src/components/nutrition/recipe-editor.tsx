"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/auth/form-parts";
import { ErrorState } from "@/components/common/states";
import { formatNumber } from "@/i18n";
import { recipeNutrition } from "@/lib/calc/recipe";
import { PREPARATION_LABELS } from "@/lib/food-search";
import type { FoodItem } from "@/server/dal/nutrition";
import { deleteRecipe, saveRecipe } from "@/server/actions/nutrition";
import { FoodList, SearchBox, useFoodSearch } from "./food-search";
import { confirmDialog } from "@/components/common/confirm-dialog";

interface Ingredient {
  key: string;
  food: FoodItem;
  grams: string;
}

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
const toNum = (s: string) => {
  const n = Number(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

export function RecipeEditor({
  recipe,
}: {
  recipe?: {
    id: string;
    name: string;
    servings: number;
    cookedWeightG: number | null;
    instructions: string | null;
    ingredients: Array<{ food: FoodItem; grams: number }>;
  };
}) {
  const router = useRouter();
  const [name, setName] = useState(recipe?.name ?? "");
  const [servings, setServings] = useState(recipe ? String(recipe.servings).replace(".", ",") : "2");
  const [cooked, setCooked] = useState(recipe?.cookedWeightG ? String(recipe.cookedWeightG).replace(".", ",") : "");
  const [instructions, setInstructions] = useState(recipe?.instructions ?? "");
  const [items, setItems] = useState<Ingredient[]>(
    () => recipe?.ingredients.map((i, n) => ({ key: `${i.food.id}-${n}`, food: i.food, grams: String(i.grams).replace(".", ",") })) ?? [],
  );
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const valid = items.filter((i) => toNum(i.grams) > 0);
  const s = toNum(servings);
  const nutrition =
    valid.length && s > 0
      ? recipeNutrition(
          valid.map((i) => ({ per100: i.food.per100, grams: toNum(i.grams) })),
          s,
          toNum(cooked) > 0 ? toNum(cooked) : null,
        )
      : null;

  const save = () =>
    start(async () => {
      setFormError(null);
      const res = await saveRecipe({
        id: recipe?.id,
        name,
        servings,
        cookedWeightG: cooked,
        instructions,
        items: items.map((i) => ({ foodId: i.food.id, grams: i.grams })),
      });
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.message ?? "Nepavyko išsaugoti.");
        return;
      }
      toast.success(res.message ?? "Išsaugota.");
      router.push("/nutrition/recipes");
    });

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {formError ? <ErrorState title={formError} /> : null}

      <div className="space-y-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <Field label="Pavadinimas" name="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Porcijų skaičius" name="servings" inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} error={errors.servings} />
          <Field
            label="Pagaminto svoris (g)"
            name="cookedWeightG"
            inputMode="decimal"
            placeholder="Neprivaloma"
            value={cooked}
            onChange={(e) => setCooked(e.target.value)}
            error={errors.cookedWeightG}
          />
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">
          Pasverkite visą pagamintą patiekalą – tada galėsite tiksliai įrašyti suvalgytą kiekį. Gaminant keičiasi svoris (vanduo), ne maistinės medžiagos.
        </p>
      </div>

      <div className="space-y-3 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Ingredientai</h2>
          <Button type="button" variant="secondary" onClick={() => setPicking(true)}>
            <Plus />
            Pridėti
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Įveskite kiekį taip, kaip svėrėte (pvz. sausi makaronai – „prieš gaminant“).</p>
        {errors.items ? <p className="text-sm text-destructive">{errors.items}</p> : null}
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Dar nėra ingredientų.</p>
        ) : (
          <ul className="space-y-2">
            {items.map((i) => (
              <li key={i.key} className="flex items-center gap-2 rounded-2xl bg-muted p-2 pl-3">
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">{i.food.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {[i.food.brand, PREPARATION_LABELS[i.food.preparation]].filter(Boolean).join(" · ") || `${formatNumber(i.food.per100.kcal)} kcal / 100 g`}
                  </span>
                </span>
                <Label className="sr-only" htmlFor={`g-${i.key}`}>
                  {i.food.name}: kiekis gramais
                </Label>
                <div className="relative w-24 shrink-0">
                  <Input
                    id={`g-${i.key}`}
                    inputMode="decimal"
                    value={i.grams}
                    aria-invalid={!(toNum(i.grams) > 0) || undefined}
                    onChange={(e) => setItems((list) => list.map((x) => (x.key === i.key ? { ...x, grams: e.target.value } : x)))}
                    className="h-10 pr-7 text-right"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">g</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Pašalinti: ${i.food.name}`}
                  onClick={() => setItems((list) => list.filter((x) => x.key !== i.key))}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6" aria-live="polite">
        <h2 className="mb-3 text-base font-semibold">Maistinė vertė</h2>
        {nutrition ? (
          <dl className="tabular grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <Stat label="Visas receptas" value={`${formatNumber(Math.round(nutrition.total.kcal))} kcal`} />
            <Stat label="1 porcija" value={`${formatNumber(Math.round(nutrition.perServing.kcal))} kcal`} />
            <Stat
              label="100 g patiekalo"
              value={nutrition.per100gCooked ? `${formatNumber(Math.round(nutrition.per100gCooked.kcal))} kcal` : "Įveskite svorį"}
            />
            <Stat label="Baltymai / porc." value={`${r1(nutrition.perServing.protein)} g`} />
            <Stat label="Angliav. / porc." value={`${r1(nutrition.perServing.carbs)} g`} />
            <Stat label="Riebalai / porc." value={`${r1(nutrition.perServing.fat)} g`} />
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Pridėkite ingredientų ir porcijų skaičių.</p>
        )}
      </div>

      <div className="space-y-2 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <Label htmlFor="instructions">Gaminimo eiga</Label>
        <Textarea id="instructions" rows={4} maxLength={10000} placeholder="Neprivaloma" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </div>

      <div className="flex gap-2">
        {recipe ? (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            aria-label="Ištrinti receptą"
            disabled={pending}
            onClick={async () => {
              if (!(await confirmDialog({ title: "Ištrinti receptą?", body: "Dienoraščio įrašai liks.", confirmLabel: "Ištrinti", destructive: true }))) return;
              start(async () => {
                const res = await deleteRecipe(recipe.id);
                if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                toast.success(res.message ?? "Ištrinta.");
                router.push("/nutrition/recipes");
              });
            }}
          >
            <Trash2 />
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="flex-1" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Išsaugoti receptą
        </Button>
      </div>

      <IngredientPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(food) => {
          setItems((list) => [...list, { key: `${food.id}-${Date.now()}`, food, grams: "100" }]);
          setErrors((e) => ({ ...e, items: undefined }));
          setPicking(false);
        }}
      />
    </form>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold">{value}</dd>
    </div>
  );
}

function IngredientPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (f: FoodItem) => void }) {
  const search = useFoodSearch();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[85dvh] max-w-[calc(100%-2rem)] flex-col rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pridėti ingredientą</DialogTitle>
          <DialogDescription>Ieškokite produktų duomenų bazėje ar tarp savo produktų.</DialogDescription>
        </DialogHeader>
        <SearchBox value={search.query} onChange={search.setQuery} pending={search.pending} autoFocus />
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {search.results === null ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Įveskite bent 2 raides.</p>
          ) : search.results.length === 0 && !search.pending ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nerasta. Produktą galite sukurti skiltyje „Mano produktai“.</p>
          ) : (
            <FoodList foods={search.results} onPick={onPick} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
