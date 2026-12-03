import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import type { DataColor } from "./progress-ring";

const BG: Record<DataColor, string> = {
  kcal: "bg-kcal",
  protein: "bg-protein",
  carbs: "bg-carbs",
  fat: "bg-fat",
  fiber: "bg-fiber",
  water: "bg-water",
  muted: "bg-muted-foreground",
};

interface NutrientBarProps {
  label: string;
  value: number;
  unit: string;
  /** Optional reference amount. Shown as context, never as a limit. */
  target?: number | null;
  color: DataColor;
  /** e.g. fiber total is a lower bound when some foods lack fiber data */
  incomplete?: boolean;
  className?: string;
}

export function NutrientBar({ label, value, unit, target, color, incomplete, className }: NutrientBarProps) {
  const pct = target && target > 0 ? Math.min(100, (value / target) * 100) : null;
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <span className={cn("size-2 rounded-full", BG[color])} aria-hidden />
          {label}
        </span>
        <span className="tabular font-medium">
          {incomplete ? "≥ " : ""}
          {formatNumber(Math.round(value))}
          {target ? <span className="text-muted-foreground"> / {formatNumber(target)}</span> : null}
          <span className="ml-0.5 text-muted-foreground">{unit}</span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-[width] duration-700 ease-out", BG[color], pct === null && "opacity-40")}
          style={{ width: `${pct ?? (value > 0 ? 100 : 0)}%` }}
        />
      </div>
    </div>
  );
}
