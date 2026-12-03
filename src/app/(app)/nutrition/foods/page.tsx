import Link from "next/link";
import { Package, Plus } from "lucide-react";
import { EmptyState } from "@/components/common/states";
import { getOwnFoods } from "@/server/dal/nutrition";
import { PREPARATION_LABELS } from "@/lib/food-search";
import { formatNumber } from "@/i18n";

export const metadata = { title: "Mano produktai" };

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export default async function OwnFoodsPage() {
  const foods = await getOwnFoods();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Jūsų sukurti produktai. Matomi tik jums.</p>
        <Link
          href="/nutrition/foods/new"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Plus className="size-4" aria-hidden />
          Naujas
        </Link>
      </div>
      {foods.length === 0 ? (
        <EmptyState icon={Package} title="Dar nesukūrėte produktų" body="Jei produkto nerandate paieškoje, sukurkite jį pagal etiketę." />
      ) : (
        <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
          {foods.map((f) => (
            <li key={f.id}>
              <Link
                href={`/nutrition/foods/${f.id}`}
                className="block rounded-xl px-3 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="block text-sm font-medium">
                  {f.name}
                  {f.preparation !== "na" ? <span className="font-normal text-muted-foreground"> · {PREPARATION_LABELS[f.preparation]}</span> : null}
                </span>
                <span className="tabular block text-xs text-muted-foreground">
                  {f.brand ? `${f.brand} · ` : ""}100 g: {formatNumber(f.per100.kcal)} kcal · B {r1(f.per100.protein)} · A {r1(f.per100.carbs)} · R {r1(f.per100.fat)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
