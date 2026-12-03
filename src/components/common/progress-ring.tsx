import { cn } from "@/lib/utils";

export type DataColor = "kcal" | "protein" | "carbs" | "fat" | "fiber" | "water" | "muted";

const STROKE: Record<DataColor, string> = {
  kcal: "stroke-kcal",
  protein: "stroke-protein",
  carbs: "stroke-carbs",
  fat: "stroke-fat",
  fiber: "stroke-fiber",
  water: "stroke-water",
  muted: "stroke-muted-foreground",
};

interface ProgressRingProps {
  /** Fraction 0..n. Values above 1 fill the ring; they are not shown as an error. */
  value: number | null;
  size?: number;
  thickness?: number;
  color?: DataColor;
  label?: string;
  children?: React.ReactNode;
  className?: string;
}

/**
 * Circular progress. Targets in NUTRIX are guidance, never limits, so going
 * past 100 % keeps the same colour — no red "over budget" state.
 */
export function ProgressRing({ value, size = 120, thickness = 10, color = "kcal", label, children, className }: ProgressRingProps) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const fraction = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div
      className={cn("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
      role={value === null ? undefined : "img"}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={thickness} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          className={cn(STROKE[color], "transition-[stroke-dashoffset] duration-700 ease-out")}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
