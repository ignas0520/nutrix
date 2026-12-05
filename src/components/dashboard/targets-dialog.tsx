"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, Bot, Calculator, Loader2, Sparkles, Target } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataBadge } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { proposeDailyTargets, saveDailyTargets, type TargetProposal } from "@/server/actions/targets";

type Fields = { kcal: string; proteinG: string; fiberG: string; waterMl: string; steps: string };
const toStr = (n: number | null) => (n === null ? "" : String(n));
const toInt = (s: string) => {
  const n = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? null : Math.round(n);
};

/** Button that opens the AI coach's target proposal. `autoOpen` pops it up once (per browser) when no targets exist. */
export function TargetsButton({ label, variant = "default", className, autoOpen = false }: { label: string; variant?: "default" | "secondary" | "ghost"; className?: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!autoOpen) return;
    // Mark as seen only when the pop-up actually opens (a cancelled, double-invoked effect must not consume it).
    const t = setTimeout(() => {
      try {
        if (localStorage.getItem("nutrix.targets.popup") === "1") return;
        localStorage.setItem("nutrix.targets.popup", "1");
      } catch {
        return; // storage blocked: don't pop up on every visit
      }
      setOpen(true);
    }, 1200);
    return () => clearTimeout(t);
  }, [autoOpen]);
  return (
    <>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        <Target />
        {label}
      </Button>
      <TargetsDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function TargetsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        {open ? <TargetsBody onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TargetsBody({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<TargetProposal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<Fields | null>(null);
  const [saving, startSave] = useTransition();

  useEffect(() => {
    let cancelled = false;
    proposeDailyTargets()
      .then((res) => {
        if (cancelled) return;
        if (res.status === "error") return setError(res.message);
        setData(res.data);
        const p = res.data.proposal;
        setF({ kcal: toStr(p.kcal), proteinG: toStr(p.proteinG), fiberG: toStr(p.fiberG), waterMl: toStr(p.waterMl), steps: toStr(p.steps) });
      })
      .catch(() => !cancelled && setError("Nėra ryšio. Bandykite dar kartą."));
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Dienos orientyrai</DialogTitle>
          <DialogDescription>{error}</DialogDescription>
        </DialogHeader>
        <Button variant="secondary" onClick={onClose}>
          Uždaryti
        </Button>
      </>
    );
  }
  if (!data || !f) {
    return (
      <div role="status" className="flex flex-col items-center gap-3 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary">
          <Bot className="size-6" aria-hidden />
        </span>
        <p className="font-medium">AI treneris ruošia jūsų orientyrus…</p>
        <Loader2 className="size-5 animate-spin text-primary" aria-hidden />
      </div>
    );
  }

  const p = data.proposal;
  const fields: Array<{ key: keyof Fields; label: string; unit: string; show: boolean }> = [
    { key: "kcal", label: "Energija", unit: "kcal", show: !data.isMinor && p.kcal !== null },
    { key: "proteinG", label: "Baltymai", unit: "g", show: true },
    { key: "fiberG", label: "Skaidulos", unit: "g", show: true },
    { key: "waterMl", label: "Vanduo", unit: "ml", show: true },
    { key: "steps", label: "Žingsniai", unit: "", show: true },
  ];
  const facts = [
    data.facts.heightCm ? `${formatNumber(data.facts.heightCm)} cm` : null,
    data.facts.weightKg ? `${formatNumber(data.facts.weightKg, { maximumFractionDigits: 1 })} kg` : null,
    data.facts.age ? `${data.facts.age} m.` : null,
  ].filter(Boolean);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Target className="size-5 text-primary" aria-hidden />
          Jūsų dienos orientyrai
        </DialogTitle>
        <DialogDescription>
          {facts.length ? `Pagal: ${facts.join(" · ")}${data.facts.goals.length ? ` · ${data.facts.goals.join(", ")}` : ""}.` : "Pagal jūsų profilį."} Tai gairės, ne ribos – galite pakeisti.
        </DialogDescription>
      </DialogHeader>

      {p.missing.length ? (
        <p className="flex gap-2 rounded-2xl bg-warning/10 p-3 text-sm ring-1 ring-warning/25">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            Trūksta: {p.missing.join(", ")}.{" "}
            <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline" onClick={onClose}>
              Papildyti profilį
            </Link>
          </span>
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {fields
          .filter((x) => x.show)
          .map((x) => (
            <label key={x.key} className={cn("space-y-1 rounded-2xl bg-muted p-3", x.key === "kcal" && "col-span-2")}>
              <span className="flex items-center justify-between text-xs text-muted-foreground">
                {x.label}
                {x.key === "kcal" ? <DataBadge status="estimate" /> : null}
              </span>
              <span className="flex items-baseline gap-1.5">
                <input
                  inputMode="numeric"
                  value={f[x.key]}
                  onChange={(e) => setF({ ...f, [x.key]: e.target.value })}
                  onFocus={(e) => e.target.select()}
                  aria-label={`${x.label}${x.unit ? `, ${x.unit}` : ""}`}
                  className="tabular w-full min-w-0 bg-transparent text-xl font-semibold outline-none focus-visible:underline"
                />
                <span className="text-sm text-muted-foreground">{x.unit}</span>
              </span>
              {x.key === "kcal" && p.kcalRange ? (
                <span className="block text-[11px] text-muted-foreground">
                  Kasdienis poreikis apie {formatNumber(p.kcalRange.low)}–{formatNumber(p.kcalRange.high)} kcal (be treniruočių)
                </span>
              ) : null}
            </label>
          ))}
      </div>

      <section className="space-y-2 rounded-2xl bg-primary/8 p-4 ring-1 ring-primary/25">
        <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
          {data.ai ? <Sparkles className="size-3.5" aria-hidden /> : <Calculator className="size-3.5" aria-hidden />}
          {data.ai ? "AI trenerio rekomendacijos" : "Rekomendacijos pagal formules (be AI)"}
        </p>
        <p className="text-sm">{data.summary}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          {data.tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {data.ai ? <p className="text-[11px] text-muted-foreground">Skaičiai apskaičiuoti formulėmis; AI juos tik paaiškina. Tai ne medicininė konsultacija.</p> : null}
      </section>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          size="lg"
          disabled={saving}
          onClick={() =>
            startSave(async () => {
              const res = await saveDailyTargets({
                kcal: fields[0]!.show ? toInt(f.kcal) : null,
                proteinG: toInt(f.proteinG),
                fiberG: toInt(f.fiberG),
                waterMl: toInt(f.waterMl),
                steps: toInt(f.steps),
              });
              if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
              toast.success(res.message ?? "Išsaugota.", { description: "Pradžios ekrane matysite, kiek liko iki orientyrų." });
              onClose();
            })
          }
        >
          {saving ? <Loader2 className="animate-spin" /> : <Target />}
          Išsaugoti orientyrus
        </Button>
        <Button size="lg" variant="secondary" onClick={onClose} disabled={saving}>
          Ne dabar
        </Button>
      </div>
    </>
  );
}
