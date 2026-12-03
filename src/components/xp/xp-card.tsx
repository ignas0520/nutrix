"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Flame, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import type { XpSummary } from "@/lib/xp";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { WaterDialog } from "@/components/dashboard/quick-actions";
import { LevelBadge } from "./level-badge";

const SEEN_KEY = "nutrix.xp.seen";

/** Reads what the user last saw (per browser) to show "+XP" and level-ups. Never trusted for anything else. */
function useXpGain(total: number, level: number, title: string) {
  const [gain, setGain] = useState(0);
  const [levelUp, setLevelUp] = useState<{ level: number; title: string } | null>(null);
  useEffect(() => {
    // Read now, write only when the timeout runs: a cancelled (double-invoked) effect must not consume the gain.
    const t = setTimeout(() => {
      let seen: { total?: unknown; level?: unknown } | null = null;
      try {
        seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null");
        localStorage.setItem(SEEN_KEY, JSON.stringify({ total, level }));
      } catch {
        return; // storage blocked: just no animation
      }
      if (!seen || typeof seen.total !== "number" || typeof seen.level !== "number") return;
      if (total > seen.total) setGain(total - seen.total);
      if (level > seen.level) {
        // Browsers block vibration before the first tap on the page (and log an error).
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([40, 60, 40, 60, 80]);
        setLevelUp({ level, title });
      }
    }, 0);
    return () => clearTimeout(t);
  }, [total, level, title]);
  return { gain, levelUp, closeLevelUp: () => setLevelUp(null) };
}

export function XpCard({ xp }: { xp: XpSummary }) {
  const { level, streak, quests, todayXp } = xp;
  const { gain, levelUp, closeLevelUp } = useXpGain(level.totalXp, level.level, level.title);
  const [water, setWater] = useState(false);
  const pct = Math.min(100, (level.intoLevel / level.forNext) * 100);
  const doneCount = quests.filter((q) => q.done).length;

  return (
    <section aria-labelledby="xp-title" className="relative space-y-4 overflow-hidden rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
      <div className="flex items-center gap-3">
        <LevelBadge level={level.level} />
        <div className="min-w-0 flex-1">
          <h2 id="xp-title" className="flex items-baseline gap-2">
            <span className="font-semibold">{level.level} lygis</span>
            <span className="truncate text-sm text-muted-foreground">{level.title}</span>
          </h2>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={level.forNext} aria-valuenow={level.intoLevel} aria-label="Iki kito lygio">
            <div className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <p className="tabular mt-1 text-xs text-muted-foreground">
            {formatNumber(level.intoLevel)} / {formatNumber(level.forNext)} XP · šiandien +{todayXp}
          </p>
        </div>
        <div
          className={cn("flex shrink-0 flex-col items-center rounded-2xl px-3 py-1.5", streak.current > 0 ? "bg-orange-500/12 text-orange-400" : "bg-muted text-muted-foreground")}
          aria-label={`Serija: ${streak.current} d.`}
        >
          <Flame className={cn("size-5", streak.current > 0 && !streak.activeToday && "opacity-60")} aria-hidden />
          <span className="tabular text-sm font-semibold leading-tight">{streak.current}</span>
        </div>
      </div>

      {gain > 0 ? (
        <span key={level.totalXp} className="xp-pop pointer-events-none absolute top-3 right-20 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground" aria-live="polite">
          +{gain} XP
        </span>
      ) : null}

      {streak.current > 0 && !streak.activeToday ? (
        <p className="rounded-xl bg-orange-500/10 px-3 py-2 text-xs text-orange-300">Įrašykite ką nors šiandien, kad {streak.current} d. serija nenutrūktų.</p>
      ) : null}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-medium">Dienos užduotys</h3>
          <span className="tabular text-xs text-muted-foreground">
            {doneCount}/{quests.length}
          </span>
        </div>
        <ul className="space-y-1.5">
          {quests.map((q) => {
            const inner = (
              <>
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-full", q.done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  {q.done ? <Check className="size-4" aria-hidden /> : <span className="tabular text-[11px]">{q.target > 1 ? `${q.progress}/${q.target}` : ""}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block text-sm", q.done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{q.label}</span>
                  {!q.done ? <span className="block truncate text-[11px] text-muted-foreground">{q.hint}</span> : null}
                </span>
                <span className={cn("tabular shrink-0 text-xs font-medium", q.done ? "text-muted-foreground" : "text-primary")}>+{q.xp} XP</span>
              </>
            );
            const cls = "flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50";
            return (
              <li key={q.id}>
                {q.done ? (
                  <div className={cn(cls, "hover:bg-transparent")}>{inner}</div>
                ) : q.id === "water" ? (
                  <button type="button" className={cls} onClick={() => setWater(true)}>
                    {inner}
                  </button>
                ) : (
                  <Link href={q.href} className={cls}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <Link href="/achievements" className="flex items-center justify-between rounded-xl bg-muted px-3 py-2.5 text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex items-center gap-2">
          <Trophy className="size-4 text-primary" aria-hidden />
          Pasiekimai · {xp.badges.filter((b) => b.unlocked).length}/{xp.badges.length}
        </span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>

      <WaterDialog open={water} onClose={() => setWater(false)} />

      <Dialog open={levelUp !== null} onOpenChange={(o) => !o && closeLevelUp()}>
        <DialogContent className="max-w-[calc(100%-2rem)] overflow-hidden rounded-3xl text-center sm:max-w-sm">
          <div aria-hidden className="levelup-glow pointer-events-none absolute inset-x-0 -top-24 mx-auto size-64 rounded-full bg-primary/25 blur-3xl" />
          <DialogHeader className="items-center">
            <div className="levelup-pop">
              <LevelBadge level={levelUp?.level ?? level.level} size="lg" />
            </div>
            <DialogTitle className="pt-2 text-2xl">Naujas lygis!</DialogTitle>
            <DialogDescription>
              Pasiekėte {levelUp?.level} lygį – <span className="font-medium text-foreground">{levelUp?.title}</span>. Nuoseklumas atsiperka.
            </DialogDescription>
          </DialogHeader>
          <Button size="lg" className="w-full" onClick={closeLevelUp}>
            Pirmyn!
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
