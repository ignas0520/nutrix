import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  /** null = nothing logged; renders an em dash, never a made-up number */
  value: string | null;
  unit?: string;
  hint?: string;
  icon?: LucideIcon;
  badge?: React.ReactNode;
  className?: string;
}

export function StatCard({ label, value, unit, hint, icon: Icon, badge, className }: StatCardProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/[0.06]", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
          {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
          <span className="truncate">{label}</span>
        </span>
        {badge}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1">
        <span
          className={cn(
            "tabular whitespace-nowrap text-2xl font-semibold tracking-tight",
            value === null && "text-muted-foreground",
          )}
        >
          {value ?? "—"}
        </span>
        {value !== null && unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
