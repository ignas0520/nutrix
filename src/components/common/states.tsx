import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CircleDashed, CloudOff, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon: Icon = CircleDashed, title, body, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-10 text-center", className)}>
      <div className="grid size-11 place-items-center rounded-full bg-muted">
        <Icon className="size-5 text-muted-foreground" aria-hidden />
      </div>
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        {body ? <p className="mx-auto max-w-sm text-sm text-muted-foreground">{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({ title = t("errors.generic"), body, action, className }: Omit<EmptyStateProps, "icon">) {
  return (
    <div role="alert" className={cn("flex items-start gap-3 rounded-2xl bg-destructive/10 p-4 text-sm", className)}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      <div className="flex-1 space-y-1">
        <p className="font-medium text-destructive">{title}</p>
        {body ? <p className="text-muted-foreground">{body}</p> : null}
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </div>
  );
}

type DataStatus = "estimate" | "confirmed" | "unsynced";

const STATUS: Record<DataStatus, { label: () => string; className: string; icon?: LucideIcon }> = {
  estimate: { label: () => t("common.estimate"), className: "bg-warning/15 text-warning", icon: Sparkles },
  confirmed: { label: () => t("common.confirmed"), className: "bg-primary/15 text-primary" },
  unsynced: { label: () => t("common.notSynced"), className: "bg-info/15 text-info", icon: CloudOff },
};

/** Labels where a number came from. Every AI/formula value shows "Įvertis". */
export function DataBadge({ status, className }: { status: DataStatus; className?: string }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", s.className, className)}>
      {Icon ? <Icon className="size-3" aria-hidden /> : null}
      {s.label()}
    </span>
  );
}
