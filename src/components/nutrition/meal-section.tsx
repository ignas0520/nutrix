"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, CalendarDays, Copy, Loader2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/auth/form-parts";
import { DataBadge } from "@/components/common/states";
import { formatNumber } from "@/i18n";
import { addDays, toVilniusDate } from "@/lib/date";
import { nutrientsForGrams } from "@/lib/calc/nutrition";
import { MEAL_LABELS, type MealType } from "@/lib/validation/nutrition";
import type { DiaryItem, DiaryMeal } from "@/server/dal/nutrition";
import { copyMeal, deleteItem, restoreItem, saveMealAsTemplate, updateItemGrams, type ActionResult } from "@/server/actions/nutrition";

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export function useAction() {
  const [pending, start] = useTransition();
  const run = <T,>(fn: () => Promise<ActionResult<T>>, onSuccess?: (res: ActionResult<T>) => void) =>
    start(async () => {
      const res = await fn();
      if (res.status === "success") {
        if (res.message) toast.success(res.message);
        onSuccess?.(res);
      } else {
        toast.error(res.message ?? "Nepavyko.");
      }
    });
  return { pending, run };
}

export function MealSection({ meal, date }: { meal: DiaryMeal; date: string }) {
  const [editing, setEditing] = useState<DiaryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  // Items removed on screen right away (before the server confirms); "Atšaukti" restores them.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const { pending, run } = useAction();
  const label = MEAL_LABELS[meal.type];
  const items = meal.items.filter((i) => !hidden.has(i.id));
  const kcal = items.length === meal.items.length ? meal.totals.kcal : Math.round(items.reduce((s, i) => s + i.nutrients.kcal, 0));

  const unhide = (id: string) =>
    setHidden((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });

  const remove = (item: DiaryItem) => {
    setEditing(null);
    setHidden((s) => new Set(s).add(item.id));
    void (async () => {
      let res: Awaited<ReturnType<typeof deleteItem>> | null = null;
      try {
        res = await deleteItem(item.id);
      } catch {
        res = null;
      }
      if (!res || res.status === "error") {
        unhide(item.id);
        toast.error(res?.message ?? "Nepavyko ištrinti. Patikrinkite ryšį.");
        return;
      }
      const restore = res.data;
      toast.success(`Ištrinta: ${item.name}`, {
        duration: 6000,
        action: restore
          ? {
              label: "Atšaukti",
              onClick: () => {
                void restoreItem(restore)
                  .then((r) => {
                    if (r.status === "error") toast.error(r.message ?? "Nepavyko atkurti.");
                  })
                  .catch(() => toast.error("Nepavyko atkurti. Patikrinkite ryšį."));
              },
            }
          : undefined,
      });
    })();
  };

  return (
    <section aria-labelledby={`meal-${meal.type}`} className="rounded-3xl bg-card ring-1 ring-foreground/[0.06]">
      <header className="flex items-center gap-2 px-5 pt-4 pb-2">
        <h2 id={`meal-${meal.type}`} className="flex-1 text-base font-semibold">
          {label}
        </h2>
        <span className="tabular text-sm text-muted-foreground">{formatNumber(kcal)} kcal</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`${label}: daugiau veiksmų`} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => run(() => copyMeal({ fromDate: addDays(date, -1), toDate: date, mealType: meal.type }))}
            >
              <Copy />
              Kopijuoti iš vakar
            </DropdownMenuItem>
            <DropdownMenuItem disabled={meal.items.length === 0} onSelect={() => setCopying(true)}>
              <CalendarDays />
              Kopijuoti į kitą dieną…
            </DropdownMenuItem>
            <DropdownMenuItem disabled={meal.items.length === 0} onSelect={() => setSaving(true)}>
              <Bookmark />
              Išsaugoti kaip valgį
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {items.length > 0 ? (
        <ul className="divide-y divide-border px-2">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setEditing(item)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.name}</span>
                  <span className="tabular block text-xs text-muted-foreground">
                    {r1(item.grams)} g · B {r1(item.nutrients.protein)} · A {r1(item.nutrients.carbs)} · R {r1(item.nutrients.fat)}
                  </span>
                </span>
                {item.isEstimate ? <DataBadge status="estimate" /> : null}
                <span className="tabular shrink-0 text-sm">{formatNumber(item.nutrients.kcal)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="px-3 pt-1 pb-3">
        <Link
          href={`/nutrition/add?date=${date}&meal=${meal.type}`}
          className="flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium text-primary outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Plus className="size-4" aria-hidden />
          Pridėti
        </Link>
      </div>

      <EditItemDialog item={editing} onClose={() => setEditing(null)} onDelete={remove} />
      <SaveTemplateDialog
        open={saving}
        onClose={() => setSaving(false)}
        mealId={meal.id}
        defaultName={`${label} ${date}`}
      />
      <CopyToDayDialog open={copying} onClose={() => setCopying(false)} fromDate={date} mealType={meal.type} count={items.length} />
    </section>
  );
}

function EditItemDialog({ item, onClose, onDelete }: { item: DiaryItem | null; onClose: () => void; onDelete: (item: DiaryItem) => void }) {
  return (
    <Dialog open={item !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        {item ? <EditItemForm key={item.id} item={item} onClose={onClose} onDelete={onDelete} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function EditItemForm({ item, onClose, onDelete }: { item: DiaryItem; onClose: () => void; onDelete: (item: DiaryItem) => void }) {
  const [grams, setGrams] = useState(String(item.grams).replace(".", ","));
  const { pending, run } = useAction();
  const g = Number(grams.replace(",", "."));
  const preview = Number.isFinite(g) && g > 0 ? nutrientsForGrams(item.per100, g) : null;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{item.name}</DialogTitle>
        <DialogDescription>
          100 g: {formatNumber(item.per100.kcal)} kcal · B {r1(item.per100.protein)} · A {r1(item.per100.carbs)} · R {r1(item.per100.fat)}
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => updateItemGrams({ itemId: item.id, grams }), onClose);
        }}
      >
        <Field label="Kiekis (g)" name="grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} autoFocus />
        <p className="tabular text-sm text-muted-foreground" aria-live="polite">
          {preview
            ? `${formatNumber(Math.round(preview.kcal))} kcal · B ${r1(preview.protein)} g · A ${r1(preview.carbs)} g · R ${r1(preview.fat)} g`
            : "Įveskite kiekį."}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={pending}
            onClick={() => onDelete(item)}
            aria-label="Ištrinti įrašą"
          >
            <Trash2 />
          </Button>
          <Button type="submit" size="lg" className="flex-1" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </div>
      </form>
    </>
  );
}

function SaveTemplateDialog({
  open,
  onClose,
  mealId,
  defaultName,
}: {
  open: boolean;
  onClose: () => void;
  mealId: string | null;
  defaultName: string;
}) {
  const [name, setName] = useState(defaultName);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Išsaugoti kaip valgį</DialogTitle>
          <DialogDescription>Vėliau galėsite jį pridėti vienu paspaudimu.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!mealId) return;
            run(() => saveMealAsTemplate({ mealId, name }), onClose);
          }}
        >
          <Field label="Pavadinimas" name="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <Button type="submit" size="lg" className="w-full" disabled={pending || !mealId}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Išsaugoti
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export type { MealType };

/** Copy this meal's items to another (past or today) day; the same meal type. */
function CopyToDayDialog({ open, onClose, fromDate, mealType, count }: { open: boolean; onClose: () => void; fromDate: string; mealType: MealType; count: number }) {
  const today = toVilniusDate();
  const [to, setTo] = useState(() => (fromDate < today ? today : addDays(today, -1)));
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Kopijuoti: {MEAL_LABELS[mealType]}</DialogTitle>
          <DialogDescription>
            {count} įraš. bus pridėta į pasirinktos dienos „{MEAL_LABELS[mealType].toLowerCase()}“. Esami tos dienos įrašai liks.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!to || to > today) return void toast.error("Pasirinkite šiandieną arba ankstesnę dieną.");
            run(() => copyMeal({ fromDate, toDate: to, mealType }), onClose);
          }}
        >
          <Field label="Į dieną" name="toDate" type="date" max={today} value={to} onChange={(e) => setTo(e.target.value)} />
          <Button type="submit" size="lg" className="w-full" disabled={pending || !to}>
            {pending ? <Loader2 className="animate-spin" /> : <Copy />}
            Kopijuoti
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
