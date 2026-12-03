"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { nutrientsForGrams, sumNutrients } from "@/lib/calc/nutrition";
import { MEAL_LABELS, type MealType } from "@/lib/validation/nutrition";
import type { SavedMeal } from "@/server/dal/nutrition";
import { addSavedMeal } from "@/server/actions/nutrition";
import { showLogged } from "./portion-picker";

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
const parse = (s: string) => {
  const n = Number(s.replace(",", "."));
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

/** Preview of a saved meal: tick items, change grams, see the totals, then add. */
export function SavedMealDialog({ meal, mealType, date, onClose }: { meal: SavedMeal | null; mealType: MealType; date: string; onClose: () => void }) {
  return (
    <Dialog open={meal !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-md" onOpenAutoFocus={(e) => e.preventDefault()}>
        {meal ? <SavedMealForm key={meal.id} meal={meal} mealType={mealType} date={date} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SavedMealForm({ meal, mealType, date, onClose }: { meal: SavedMeal; mealType: MealType; date: string; onClose: () => void }) {
  const [rows, setRows] = useState(() => meal.items.map((i) => ({ on: true, grams: String(i.grams).replace(".", ",") })));
  const [pending, start] = useTransition();
  const chosen = meal.items.flatMap((item, k) => {
    const g = parse(rows[k]!.grams);
    return rows[k]!.on && g !== null && g > 0 ? [{ item, g }] : [];
  });
  const invalid = meal.items.some((_, k) => {
    const g = parse(rows[k]!.grams);
    return rows[k]!.on && (g === null || g <= 0 || g > 5000);
  });
  const total = sumNutrients(chosen.map(({ item, g }) => nutrientsForGrams(item.per100, g)));
  const changed = meal.items.some((i, k) => !rows[k]!.on || parse(rows[k]!.grams) !== i.grams);
  const set = (k: number, patch: Partial<{ on: boolean; grams: string }>) => setRows((r) => r.map((x, i) => (i === k ? { ...x, ...patch } : x)));

  return (
    <>
      <DialogHeader>
        <DialogTitle>{meal.name}</DialogTitle>
        <DialogDescription>Patikrinkite, kas bus pridėta. Kiekius galite pakeisti – išsaugotas valgis nesikeis.</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (invalid) return void toast.error("Kiekis turi būti tarp 1 ir 5000 g.");
          if (chosen.length === 0) return void toast.error("Pasirinkite bent vieną produktą.");
          start(async () => {
            let res: Awaited<ReturnType<typeof addSavedMeal>>;
            try {
              res = await addSavedMeal({
                templateId: meal.id,
                date,
                mealType,
                amounts: changed ? meal.items.map((i, k) => ({ index: i.index, grams: rows[k]!.on ? parse(rows[k]!.grams) : null })) : undefined,
              });
            } catch {
              return void toast.error("Nėra ryšio. Bandykite dar kartą.");
            }
            if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
            showLogged(res.data, res.message);
            onClose();
          });
        }}
      >
        <ul className="space-y-2">
          {meal.items.map((item, k) => {
            const row = rows[k]!;
            const g = parse(row.grams);
            const kcal = g && g > 0 ? Math.round((item.per100.kcal * g) / 100) : null;
            return (
              <li key={item.index} className={cn("flex items-center gap-2 rounded-2xl bg-muted p-2.5", !row.on && "opacity-50")}>
                <input
                  type="checkbox"
                  checked={row.on}
                  onChange={(e) => set(k, { on: e.target.checked })}
                  aria-label={`Įtraukti: ${item.name}`}
                  className="size-5 shrink-0 accent-[var(--color-primary)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {kcal !== null ? `${formatNumber(kcal)} kcal` : "—"}
                    {item.source ? ` · ${item.source}` : item.current ? "" : " · išsaugotos vertės (produktas ištrintas)"}
                    {item.isEstimate ? " · įvertis" : ""}
                  </span>
                </span>
                <label className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                  <input
                    inputMode="decimal"
                    value={row.grams}
                    disabled={!row.on}
                    onChange={(e) => set(k, { grams: e.target.value })}
                    onFocus={(e) => e.target.select()}
                    aria-label={`${item.name}: kiekis gramais`}
                    className="tabular h-10 w-16 rounded-lg bg-background px-2 text-center text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                  g
                </label>
              </li>
            );
          })}
        </ul>
        <dl className="tabular grid grid-cols-4 gap-2 rounded-2xl bg-muted p-3 text-center" aria-live="polite">
          {[
            ["kcal", formatNumber(Math.round(total.kcal))],
            ["Baltymai", `${r1(total.protein)} g`],
            ["Angliav.", `${r1(total.carbs)} g`],
            ["Riebalai", `${r1(total.fat)} g`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11px] text-muted-foreground">{k}</dt>
              <dd className="text-sm font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-muted-foreground">Skaičiuojama pagal dabartinius produktų duomenis ir jūsų nurodytus kiekius.</p>
        <Button type="submit" size="lg" className="w-full" disabled={pending || chosen.length === 0}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Pridėti į: {MEAL_LABELS[mealType]} ({chosen.length})
        </Button>
      </form>
    </>
  );
}
