"use client";

import { CloudOff, CloudUpload, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { describeEntry, type OutboxEntry } from "@/lib/outbox";
import { cn } from "@/lib/utils";
import { useOutbox } from "./outbox-provider";

const fmtDay = (iso: string) => new Intl.DateTimeFormat("lt-LT", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const fmtTime = (iso: string) => new Intl.DateTimeFormat("lt-LT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Vilnius" }).format(new Date(iso));

/**
 * Shown at the top of every app page while offline or while quick logs wait
 * on this device. Hidden when online with nothing pending.
 */
export function OutboxStatus({ className }: { className?: string }) {
  const outbox = useOutbox();
  if (!outbox) return null;
  const { entries, online, syncing, flush, discard } = outbox;
  if (online && entries.length === 0) return null;
  const pending = entries.filter((e) => e.status === "pending").length;

  return (
    <section
      role="status"
      aria-live="polite"
      className={cn("mb-6 space-y-3 rounded-2xl bg-card p-4 text-sm ring-1 ring-foreground/[0.06]", className)}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
          {online ? <CloudUpload className="size-4" aria-hidden /> : <CloudOff className="size-4" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-medium">
            {online ? `Nesinchronizuotų įrašų: ${entries.length}` : "Neprisijungta"}
          </p>
          <p className="text-muted-foreground">
            {online
              ? "Jie išsaugoti šiame įrenginyje ir dar neįtraukti į rodiklius."
              : "Vandenį, žingsnius ir svorį galite įrašyti – jie bus išsiųsti, kai atsiras ryšys. Kiti duomenys neatsinaujins."}
          </p>
        </div>
        {online && pending > 0 ? (
          <Button size="sm" variant="secondary" disabled={syncing} onClick={() => void flush()}>
            {syncing ? <Loader2 className="animate-spin" /> : null}
            Siųsti
          </Button>
        ) : null}
      </div>
      {entries.length > 0 ? (
        <ul className="divide-y divide-border rounded-xl bg-surface/60 px-3">
          {entries.map((e) => (
            <EntryRow key={e.id} e={e} onDiscard={() => void discard(e.id)} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function EntryRow({ e, onDiscard }: { e: OutboxEntry; onDiscard: () => void }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="tabular truncate">{describeEntry(e)}</p>
        <p className={cn("text-xs", e.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
          {fmtDay(e.date)}, {fmtTime(e.createdAt)} · {e.status === "failed" ? `Neišsiųsta: ${e.error ?? "atmesta"}` : "nesinchronizuota"}
        </p>
      </div>
      <Button size="icon" variant="ghost" className="size-9 shrink-0 text-muted-foreground" onClick={onDiscard} aria-label={`Pašalinti: ${describeEntry(e)}`}>
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}
