"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Loader2, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { DataBadge, EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { PREPARATION_LABELS, foodSourceLabel } from "@/lib/food-search";
import type { FoodItem } from "@/server/dal/nutrition";
import { searchFoodsAction, toggleFavorite } from "@/server/actions/nutrition";

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

/** Debounced server search. */
export function useFoodSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoodItem[] | null>(null);
  const [pending, start] = useTransition();
  const seq = useRef(0);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const id = ++seq.current;
    const timer = setTimeout(() => {
      start(async () => {
        const res = await searchFoodsAction(q);
        if (id === seq.current) setResults(res);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  const active = query.trim().length >= 2;
  return { query, setQuery, results: active ? results : null, pending: active && pending };
}

export function SearchBox({ value, onChange, pending, autoFocus }: { value: string; onChange: (v: string) => void; pending: boolean; autoFocus?: boolean }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoFocus={autoFocus}
        placeholder="Ieškoti produkto, pvz. avižiniai dribsniai"
        aria-label="Ieškoti produkto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pl-10"
      />
      {pending ? <Loader2 className="absolute top-1/2 right-3.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden /> : null}
    </div>
  );
}

export function FoodList({
  foods,
  onPick,
  favoriteIds,
  onFavoriteChange,
}: {
  foods: FoodItem[];
  onPick: (f: FoodItem) => void;
  favoriteIds?: Set<string>;
  onFavoriteChange?: (id: string, fav: boolean) => void;
}) {
  return (
    <ul className="divide-y divide-border">
      {foods.map((f) => (
        <li key={f.id} className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPick(f)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">
                {f.name}
                {f.preparation !== "na" ? <span className="font-normal text-muted-foreground"> · {PREPARATION_LABELS[f.preparation]}</span> : null}
              </span>
              <span className="tabular block text-xs text-muted-foreground">
                {f.brand ? `${f.brand} · ` : ""}
                100 g: {formatNumber(f.per100.kcal)} kcal · B {r1(f.per100.protein)} · A {r1(f.per100.carbs)} · R {r1(f.per100.fat)}
              </span>
              {!f.isOwn && foodSourceLabel(f) ? (
                <span className="block text-[11px] text-muted-foreground/80">Šaltinis: {foodSourceLabel(f)}</span>
              ) : null}
            </span>
            {f.isEstimate ? <DataBadge status="estimate" /> : null}
            {f.isOwn ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">Mano</span> : null}
          </button>
          {favoriteIds && onFavoriteChange ? (
            <FavoriteButton food={f} favorite={favoriteIds.has(f.id)} onChange={(fav) => onFavoriteChange(f.id, fav)} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function FavoriteButton({ food, favorite, onChange }: { food: FoodItem; favorite: boolean; onChange: (fav: boolean) => void }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-label={favorite ? `Pašalinti iš mėgstamų: ${food.name}` : `Pridėti prie mėgstamų: ${food.name}`}
      disabled={pending}
      onClick={() =>
        start(async () => {
          onChange(!favorite); // optimistic
          const res = await toggleFavorite(food.id);
          if (res.status === "error") {
            onChange(favorite);
            toast.error(res.message ?? "Nepavyko.");
          }
        })
      }
      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Star className={cn("size-5", favorite && "fill-warning text-warning")} aria-hidden />
    </button>
  );
}

export function NoResults({ query, createHref }: { query: string; createHref: string }) {
  return (
    <EmptyState
      icon={Search}
      title={`„${query}“ nerasta`}
      body="Produktų duomenų bazė dar nedidelė. Sukurkite produktą pagal etiketę – jis bus prieinamas tik jums."
      action={
        <Link href={createHref} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Sukurti produktą
        </Link>
      }
    />
  );
}
