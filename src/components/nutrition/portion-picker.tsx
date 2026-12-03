"use client";

import { History, Package } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { portionOptions } from "@/lib/portions";
import type { LoggedFeedback } from "@/server/actions/nutrition";

/** One-tap amounts: the user's last portion, the whole package, round grams. */
export function PortionPicker({
  grams,
  onChange,
  lastGrams,
  packageGrams,
}: {
  grams: string;
  onChange: (grams: string) => void;
  lastGrams?: number | null;
  packageGrams?: number | null;
}) {
  const current = Number(grams.replace(",", "."));
  const options = portionOptions({ lastGrams, packageGrams });
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Greiti kiekiai">
      {options.map((o) => {
        const active = current === o.grams;
        const Icon = o.kind === "last" ? History : o.kind === "package" ? Package : null;
        return (
          <button
            key={`${o.kind}-${o.grams}`}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(String(o.grams).replace(".", ","))}
            className={cn(
              "tabular inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]",
              active ? "bg-primary text-primary-foreground" : o.kind === "plain" ? "bg-muted hover:bg-accent" : "bg-primary/12 text-foreground ring-1 ring-primary/30 hover:bg-primary/20",
            )}
          >
            {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Success feedback after logging food: what was added and where the day stands now. */
export function showLogged(f: LoggedFeedback | undefined, fallback = "Pridėta.") {
  navigator.vibrate?.(25);
  if (!f) {
    toast.success(fallback);
    return;
  }
  toast.success(`Pridėta: ${f.name}`, { description: `+${formatNumber(f.addedKcal)} kcal · šiandien ${formatNumber(f.dayKcal)} kcal` });
}
