import { cn } from "@/lib/utils";

/** Wordmark: lime "N" tile + NUTRIX. */
export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        aria-hidden
        className="grid size-8 place-items-center rounded-[10px] bg-primary text-[15px] font-bold text-primary-foreground"
      >
        N
      </span>
      {compact ? null : <span className="text-[15px] font-semibold tracking-[0.18em]">NUTRIX</span>}
    </span>
  );
}
