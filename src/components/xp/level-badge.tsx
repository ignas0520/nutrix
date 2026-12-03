import { cn } from "@/lib/utils";

/** Hexagon level badge in the brand lime. */
export function LevelBadge({ level, size = "md" }: { level: number; size?: "md" | "lg" }) {
  return (
    <div className={cn("relative grid shrink-0 place-items-center", size === "lg" ? "size-24" : "size-14")} aria-label={`${level} lygis`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full drop-shadow-[0_6px_18px_rgb(163_230_53/0.35)]" aria-hidden>
        <polygon points="50,4 91,27 91,73 50,96 9,73 9,27" className="fill-primary" />
        <polygon points="50,14 82,32 82,68 50,86 18,68 18,32" className="fill-primary-foreground/10" />
      </svg>
      <span className={cn("tabular relative font-bold text-primary-foreground", size === "lg" ? "text-3xl" : "text-lg")}>{level}</span>
    </div>
  );
}
