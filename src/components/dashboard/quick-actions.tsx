"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bot,
  Droplets,
  Dumbbell,
  Footprints,
  Loader2,
  Plus,
  ScanBarcode,
  Scale,
  Sunrise,
  Undo2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/auth/form-parts";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import type { LogResult } from "@/lib/validation/logs";
import { describeEntry, isNetworkError, parseDraft, type OutboxKind } from "@/lib/outbox";
import { useOutbox } from "@/components/pwa/outbox-provider";
import { logWater, logWeight, setTodaySteps, undoLastWater } from "@/server/actions/logs";

type DialogId = "water" | "steps" | "weight" | null;

interface Props {
  todaySteps: number | null;
  waterTotalMl: number;
  waterEntries: number;
  latestWeightKg: number | null;
}

/**
 * Quick actions. Only actions that really work are enabled; the rest show
 * "Netrukus" until their stage ships (no fake buttons).
 */
export function QuickActions({ todaySteps, waterTotalMl, waterEntries, latestWeightKg }: Props) {
  const [open, setOpen] = useState<DialogId>(null);

  const live: Array<{ id: Exclude<DialogId, null>; label: string; icon: LucideIcon }> = [
    { id: "water", label: "Vanduo", icon: Droplets },
    { id: "steps", label: "Žingsniai", icon: Footprints },
    { id: "weight", label: "Svoris", icon: Scale },
  ];
  const soon: Array<{ label: string; icon: LucideIcon }> = [
  ];

  return (
    <section aria-labelledby="qa-title" className="space-y-3">
      <h2 id="qa-title" className="text-sm font-medium text-muted-foreground">
        Greiti veiksmai
      </h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        <Link
          href="/nutrition/add"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <UtensilsCrossed className="size-4" aria-hidden />
          </span>
          Maistas
        </Link>
        <Link
          href="/scanner"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <ScanBarcode className="size-4" aria-hidden />
          </span>
          Skenuoti
        </Link>
        <Link
          href="/activity"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <Activity className="size-4" aria-hidden />
          </span>
          Aktyvumas
        </Link>
        <Link
          href="/workouts"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <Dumbbell className="size-4" aria-hidden />
          </span>
          Treniruotė
        </Link>
        <Link
          href="/checkin"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <Sunrise className="size-4" aria-hidden />
          </span>
          Apklausa
        </Link>
        <Link
          href="/coach"
          className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-center text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
        >
          <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
            <Bot className="size-4" aria-hidden />
          </span>
          AI treneris
        </Link>
        {live.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setOpen(a.id)}
            className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-card text-xs font-medium ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
          >
            <span className="grid size-8 place-items-center rounded-full bg-primary/15 text-primary">
              <a.icon className="size-4" aria-hidden />
            </span>
            {a.label}
          </button>
        ))}
        {soon.map((a) => (
          <div
            key={a.label}
            aria-disabled="true"
            title="Bus prieinama vėlesniame etape"
            className="hidden h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border px-1 text-center text-xs text-muted-foreground sm:flex"
          >
            <a.icon className="size-4" aria-hidden />
            <span className="leading-tight">{a.label}</span>
            <span className="text-[10px] uppercase tracking-wider opacity-70">Netrukus</span>
          </div>
        ))}
      </div>
      {soon.length > 0 ? <p className="text-xs text-muted-foreground sm:hidden">
        Netrukus: {soon.map((a) => (a.label.startsWith("AI") ? a.label : a.label.toLowerCase())).join(", ")}.
      </p> : null}

      <WaterDialog open={open === "water"} onClose={() => setOpen(null)} totalMl={waterTotalMl} entries={waterEntries} />
      <StepsDialog open={open === "steps"} onClose={() => setOpen(null)} current={todaySteps} />
      <WeightDialog open={open === "weight"} onClose={() => setOpen(null)} latest={latestWeightKg} />
    </section>
  );
}

/** How to keep this log on the device when there is no connection. */
type Offline = { kind: OutboxKind; raw: unknown };

function useLogAction() {
  const [pending, start] = useTransition();
  const [fieldError, setFieldError] = useState<string | undefined>();
  const outbox = useOutbox();

  const queue = async (o: Offline, onSuccess?: () => void): Promise<void> => {
    const p = parseDraft(o.kind, o.raw);
    if (!p.ok) {
      setFieldError(p.error);
      return;
    }
    if (!outbox) {
      toast.error("Nėra ryšio. Bandykite dar kartą.");
      return;
    }
    try {
      await outbox.enqueue(p.draft);
      toast.success(`${describeEntry(p.draft)} – išsaugota įrenginyje. Bus išsiųsta atsiradus ryšiui.`);
      onSuccess?.();
    } catch {
      toast.error("Nėra ryšio, o naršyklė neleidžia saugoti duomenų įrenginyje.");
    }
  };

  const run = (fn: () => Promise<LogResult>, onSuccess?: () => void, offline?: Offline) =>
    start(async () => {
      setFieldError(undefined);
      if (offline && !navigator.onLine) return queue(offline, onSuccess);
      let res: LogResult;
      try {
        res = await fn();
      } catch (err) {
        if (!isNetworkError(err)) {
          toast.error("Nepavyko. Bandykite dar kartą.");
        } else if (offline) {
          await queue(offline, onSuccess);
        } else {
          toast.error("Nėra ryšio. Šį veiksmą galima atlikti tik prisijungus.");
        }
        return;
      }
      if (res.status === "success") {
        toast.success(res.message ?? "Išsaugota.");
        onSuccess?.();
      } else if (res.fieldError) {
        setFieldError(res.fieldError);
      } else {
        toast.error(res.message ?? "Nepavyko.");
      }
    });
  return { pending, fieldError, setFieldError, run };
}

function QuickDialog({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function WaterDialog({ open, onClose, totalMl, entries }: { open: boolean; onClose: () => void; totalMl?: number; entries?: number }) {
  const { pending, fieldError, run } = useLogAction();
  const [custom, setCustom] = useState("");
  return (
    <QuickDialog open={open} onClose={onClose} title="Vanduo" description={totalMl === undefined ? "Kiek išgėrėte?" : `Šiandien: ${formatNumber(totalMl)} ml`}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {[250, 330, 500].map((ml) => (
            <Button key={ml} variant="secondary" size="lg" disabled={pending} onClick={() => run(() => logWater({ ml }), undefined, { kind: "water", raw: { ml } })}>
              +{ml} ml
            </Button>
          ))}
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => logWater({ ml: custom }), () => setCustom(""), { kind: "water", raw: { ml: custom } });
          }}
        >
          <Field
            className="flex-1"
            label="Kitas kiekis (ml)"
            name="ml"
            inputMode="numeric"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            error={fieldError}
          />
          <Button type="submit" size="icon" className={cn("size-11", fieldError && "mb-7")} disabled={pending} aria-label="Pridėti">
            {pending ? <Loader2 className="animate-spin" /> : <Plus />}
          </Button>
        </form>
        {entries && entries > 0 ? (
          <Button variant="ghost" className="w-full text-muted-foreground" disabled={pending} onClick={() => run(() => undoLastWater())}>
            <Undo2 />
            Atšaukti paskutinį įrašą
          </Button>
        ) : null}
      </div>
    </QuickDialog>
  );
}

export function StepsDialog({ open, onClose, current = null }: { open: boolean; onClose: () => void; current?: number | null }) {
  const { pending, fieldError, run } = useLogAction();
  const [value, setValue] = useState(current === null ? "" : String(current));
  return (
    <QuickDialog
      open={open}
      onClose={onClose}
      title="Šiandienos žingsniai"
      description="Įveskite visą dienos skaičių iš telefono ar laikrodžio. Jis pakeis ankstesnę šiandienos reikšmę."
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setTodaySteps({ steps: value }), onClose, { kind: "steps", raw: { steps: value } });
        }}
      >
        <Field label="Žingsniai" name="steps" inputMode="numeric" autoFocus value={value} onChange={(e) => setValue(e.target.value)} error={fieldError} placeholder="pvz. 8000" />
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Išsaugoti
        </Button>
      </form>
    </QuickDialog>
  );
}

export function WeightDialog({ open, onClose, latest = null }: { open: boolean; onClose: () => void; latest?: number | null }) {
  const { pending, fieldError, run } = useLogAction();
  const [value, setValue] = useState("");
  return (
    <QuickDialog
      open={open}
      onClose={onClose}
      title="Svoris"
      description={
        latest !== null
          ? `Paskutinis įrašas: ${formatNumber(latest)} kg. Geriausia sverti ryte, panašiomis sąlygomis.`
          : "Geriausia sverti ryte, panašiomis sąlygomis."
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => logWeight({ weightKg: value }),
            () => {
              setValue("");
              onClose();
            },
            { kind: "weight", raw: { weightKg: value } },
          );
        }}
      >
        <Field label="Svoris (kg)" name="weightKg" inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} error={fieldError} placeholder="pvz. 72,4" />
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Išsaugoti
        </Button>
      </form>
    </QuickDialog>
  );
}
