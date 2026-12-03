"use client";

import { useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Bot, Camera, Droplets, Dumbbell, Footprints, Plus, Scale, ScanBarcode, Search, Sunrise } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StepsDialog, WaterDialog, WeightDialog } from "@/components/dashboard/quick-actions";

type DialogId = "water" | "steps" | "weight" | null;

const LINKS: Array<{ href: string; label: string; hint: string; icon: LucideIcon }> = [
  { href: "/nutrition/photo", label: "Nuotrauka", hint: "AI atpažins lėkštę", icon: Camera },
  { href: "/nutrition/add", label: "Ieškoti maisto", hint: "Paieška, mėgstami", icon: Search },
  { href: "/workouts", label: "Treniruotė", hint: "Pradėti ar tęsti", icon: Dumbbell },
  { href: "/checkin", label: "Apklausa", hint: "Rytinė / vakarinė", icon: Sunrise },
  { href: "/coach", label: "AI treneris", hint: "Paklausti patarimo", icon: Bot },
];

const DIALOGS: Array<{ id: Exclude<DialogId, null>; label: string; hint: string; icon: LucideIcon }> = [
  { id: "water", label: "Vanduo", hint: "+250 / 330 / 500 ml", icon: Droplets },
  { id: "weight", label: "Svoris", hint: "Šiandienos svėrimas", icon: Scale },
  { id: "steps", label: "Žingsniai", hint: "Dienos skaičius", icon: Footprints },
];

const tile =
  "flex h-[72px] items-center gap-3 rounded-2xl bg-muted px-3.5 text-left outline-none transition-[transform,background-color] active:scale-[0.98] active:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Centre button of the mobile bar: one menu for everything you log during the
 * day. Scanning stays the big first choice; water/weight/steps open right here.
 */
export function QuickAddButton({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogId>(null);
  const openDialog = (id: Exclude<DialogId, null>) => {
    setOpen(false);
    setDialog(id);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Įrašyti"
        aria-haspopup="dialog"
        aria-current={active ? "page" : undefined}
        className={cn(
          "-mt-5 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_8px_24px_-6px_rgb(163_230_53/0.55)] outline-none transition-transform active:scale-95",
          "focus-visible:ring-3 focus-visible:ring-ring",
        )}
      >
        <Plus className={cn("size-7 transition-transform duration-200", open && "rotate-45")} aria-hidden />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl border-border bg-card pb-safe">
          <SheetHeader>
            <SheetTitle>Ką įrašyti?</SheetTitle>
            <SheetDescription className="sr-only">Greitas įrašymas: maistas, vanduo, svoris, žingsniai, treniruotė, apklausa</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-4">
            <Link
              href="/scanner"
              onClick={() => setOpen(false)}
              className="flex h-20 items-center gap-4 rounded-2xl bg-primary px-4 text-primary-foreground outline-none transition-transform active:scale-[0.98] focus-visible:ring-3 focus-visible:ring-ring"
            >
              <span className="grid size-12 place-items-center rounded-xl bg-primary-foreground/10">
                <ScanBarcode className="size-6" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-semibold">Skenuoti produktą</span>
                <span className="block text-xs opacity-80">Nukreipkite kamerą į brūkšninį kodą</span>
              </span>
            </Link>
            <div className="grid grid-cols-2 gap-2">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={tile}>
                  <l.icon className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{l.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{l.hint}</span>
                  </span>
                </Link>
              ))}
              {DIALOGS.map((d) => (
                <button key={d.id} type="button" onClick={() => openDialog(d.id)} className={tile}>
                  <d.icon className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{d.label}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{d.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <WaterDialog open={dialog === "water"} onClose={() => setDialog(null)} />
      <StepsDialog open={dialog === "steps"} onClose={() => setDialog(null)} />
      <WeightDialog open={dialog === "weight"} onClose={() => setDialog(null)} />
    </>
  );
}
