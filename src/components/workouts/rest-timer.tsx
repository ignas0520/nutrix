"use client";

import { useEffect, useState } from "react";
import { Timer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatClock, restRemaining } from "@/lib/calc/workout";

/**
 * Rest countdown pinned above the mobile bottom nav. Counts down to a fixed
 * end time (not ticks), so it stays correct after the phone sleeps.
 */
export function RestTimer({ endAt, total, next, onChange, onClose }: { endAt: number; total: number; next?: string; onChange: (endAt: number, total: number) => void; onClose: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const left = restRemaining(endAt, now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0) navigator.vibrate?.([200, 100, 200]);
  }, [left]);

  const done = left === 0;
  const pct = total > 0 ? Math.min(100, ((total - left) / total) * 100) : 100;

  return (
    <div
      role="timer"
      aria-live={done ? "assertive" : "off"}
      className="fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+0.75rem)] z-40 mx-auto max-w-md overflow-hidden rounded-2xl bg-popover shadow-2xl shadow-black/50 ring-1 ring-foreground/10 md:bottom-6"
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-muted">
        <div className={cn("h-full transition-[width] duration-300", done ? "bg-primary" : "bg-primary/70")} style={{ width: `${pct}%` }} />
      </div>
      <div className="flex items-center gap-3 px-4 py-3">
        <Timer className={cn("size-5 shrink-0", done ? "text-primary" : "text-muted-foreground")} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">{done ? "Poilsis baigtas" : "Poilsis"}</p>
          <p className="tabular text-xl font-semibold">{done ? "Pirmyn!" : formatClock(left)}</p>
          {next ? <p className="tabular truncate text-xs text-muted-foreground">Kitas: {next}</p> : null}
        </div>
        {!done ? (
          <>
            <Button variant="secondary" size="sm" onClick={() => onChange(Math.max(Date.now(), endAt - 15_000), Math.max(0, total - 15))}>
              −15 s
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onChange(endAt + 15_000, total + 15)}>
              +15 s
            </Button>
          </>
        ) : null}
        <Button variant="ghost" size="icon-sm" aria-label="Uždaryti laikmatį" onClick={onClose}>
          <X />
        </Button>
      </div>
    </div>
  );
}
