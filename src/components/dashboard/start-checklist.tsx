"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Rocket, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { allDone, type StartStep } from "@/lib/start-checklist";
import { WaterDialog } from "./quick-actions";

const HIDE_KEY = "nutrix.start.hidden";

/**
 * "Pradėk čia" — shown to new users until every step has a real record, or until
 * hidden. Finishing the last step shows a one-time "all set" message.
 */
export function StartChecklist({ steps }: { steps: StartStep[] }) {
  const [hidden, setHidden] = useState(true); // avoid a flash before storage is read
  const [water, setWater] = useState(false);
  const done = steps.filter((s) => s.done).length;
  const complete = allDone(steps);

  useEffect(() => {
    const t = setTimeout(() => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(HIDE_KEY);
        if (complete && stored !== "done") {
          localStorage.setItem(HIDE_KEY, "done");
          toast.success("Viskas paruošta!", { description: "Išbandėte visas pagrindines NUTRIX dalis." });
        }
      } catch {
        stored = null;
      }
      setHidden(complete || stored === "manual" || stored === "done");
    }, 0);
    return () => clearTimeout(t);
  }, [complete]);

  if (hidden) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDE_KEY, "manual");
    } catch {
      /* ignore */
    }
  };
  const next = steps.find((s) => !s.done);

  return (
    <section aria-labelledby="start-title" className="space-y-3 rounded-3xl bg-card p-4 ring-1 ring-primary/30 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
          <Rocket className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="start-title" className="font-semibold">
            Pradėk čia
          </h2>
          <p className="text-xs text-muted-foreground">
            {done}/{steps.length} – po kelias minutes susipažinsite su visa programa.
          </p>
        </div>
        <button
          type="button"
          onClick={hide}
          aria-label="Paslėpti „Pradėk čia“"
          className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-label="Pradžios žingsniai">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="space-y-1">
        {steps.map((s) => {
          const inner = (
            <>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", s.done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                {s.done ? <Check className="size-4" aria-hidden /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", s.done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{s.label}</span>
                {!s.done ? <span className="block truncate text-[11px] text-muted-foreground">{s.hint}</span> : null}
              </span>
              {!s.done ? <ChevronRight className={cn("size-4 shrink-0", s.id === next?.id ? "text-primary" : "text-muted-foreground")} aria-hidden /> : null}
            </>
          );
          const cls = cn(
            "flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            !s.done && "hover:bg-muted",
            s.id === next?.id && "bg-primary/8",
          );
          if (s.done) return <li key={s.id} className={cls}>{inner}</li>;
          return (
            <li key={s.id}>
              {s.href.startsWith("dialog:") ? (
                <button type="button" className={cls} onClick={() => setWater(true)}>
                  {inner}
                </button>
              ) : (
                <Link href={s.href} className={cls}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <WaterDialog open={water} onClose={() => setWater(false)} />
    </section>
  );
}
