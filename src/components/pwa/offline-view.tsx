"use client";

import { useState, useSyncExternalStore } from "react";
import { CloudOff, Droplets, Footprints, Loader2, RotateCw, Scale } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/auth/form-parts";
import { Logo } from "@/components/layout/logo";
import { describeEntry, parseDraft, type OutboxKind } from "@/lib/outbox";
import { lastUser } from "@/lib/outbox-store";
import { OutboxProvider, useOutbox } from "./outbox-provider";
import { OutboxStatus } from "./outbox-status";

/**
 * Served by the service worker when a page cannot load offline. Lets the last
 * signed-in user on this device queue quick logs; they sync once the app is
 * open with a connection.
 */
export function OfflineView() {
  const router = useRouter();
  const userId = useSyncExternalStore(
    () => () => {},
    lastUser,
    () => null,
  );
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <Logo />
      <div className="space-y-2">
        <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
          <CloudOff className="size-5" aria-hidden />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight">Nėra interneto ryšio</h1>
        <p className="text-sm text-muted-foreground">Šis puslapis atsidarys, kai ryšys grįš. Duomenys rodomi tik prisijungus – senų skaičių nerodome.</p>
      </div>
      <Button
        size="lg"
        variant="secondary"
        onClick={() => {
          // The service worker shows this page at the URL that failed, so a reload retries that page.
          if (window.location.pathname === "/offline") router.push("/dashboard");
          else window.location.reload();
        }}
      >
        <RotateCw />
        Bandyti dar kartą
      </Button>
      {userId ? (
        <OutboxProvider userId={userId}>
          <OfflineQuickLogs />
          <OutboxStatus className="mb-0" />
        </OutboxProvider>
      ) : (
        <p className="text-sm text-muted-foreground">Prisijunkite bent kartą su ryšiu, kad galėtumėte įrašyti duomenis ir be jo.</p>
      )}
    </div>
  );
}

function OfflineQuickLogs() {
  const outbox = useOutbox();
  const [steps, setSteps] = useState("");
  const [weight, setWeight] = useState("");
  const [errors, setErrors] = useState<Partial<Record<OutboxKind, string>>>({});
  const [busy, setBusy] = useState(false);

  const save = async (kind: OutboxKind, raw: unknown, done?: () => void) => {
    const p = parseDraft(kind, raw);
    if (!p.ok) {
      setErrors((e) => ({ ...e, [kind]: p.error }));
      return;
    }
    setErrors((e) => ({ ...e, [kind]: undefined }));
    setBusy(true);
    try {
      await outbox?.enqueue(p.draft);
      toast.success(`${describeEntry(p.draft)} – išsaugota įrenginyje.`);
      done?.();
    } catch {
      toast.error("Nepavyko išsaugoti įrenginyje (naršyklė neleidžia saugoti duomenų).");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="offline-logs" className="space-y-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
      <div className="space-y-1">
        <h2 id="offline-logs" className="text-base font-semibold">
          Įrašyti be ryšio
        </h2>
        <p className="text-sm text-muted-foreground">Įrašai išsaugomi šiame įrenginyje šiandienos data ir išsiunčiami atsiradus ryšiui.</p>
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Droplets className="size-4 text-water" aria-hidden />
          Vanduo
        </p>
        <div className="grid grid-cols-3 gap-2">
          {[250, 330, 500].map((ml) => (
            <Button key={ml} variant="secondary" disabled={busy} onClick={() => void save("water", { ml })}>
              +{ml} ml
            </Button>
          ))}
        </div>
      </div>
      <OfflineField
        icon={<Footprints className="size-4 text-muted-foreground" aria-hidden />}
        label="Šiandienos žingsniai"
        name="steps"
        inputMode="numeric"
        placeholder="pvz. 8000"
        value={steps}
        onChange={setSteps}
        error={errors.steps}
        busy={busy}
        onSubmit={() => save("steps", { steps }, () => setSteps(""))}
      />
      <OfflineField
        icon={<Scale className="size-4 text-muted-foreground" aria-hidden />}
        label="Svoris (kg)"
        name="weightKg"
        inputMode="decimal"
        placeholder="pvz. 72,4"
        value={weight}
        onChange={setWeight}
        error={errors.weight}
        busy={busy}
        onSubmit={() => save("weight", { weightKg: weight }, () => setWeight(""))}
      />
    </section>
  );
}

function OfflineField(props: {
  icon: React.ReactNode;
  label: string;
  name: string;
  inputMode: "numeric" | "decimal";
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  busy: boolean;
  onSubmit: () => void;
}) {
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit();
      }}
    >
      <Field
        className="flex-1"
        label={
          <span className="flex items-center gap-2">
            {props.icon}
            {props.label}
          </span>
        }
        name={props.name}
        inputMode={props.inputMode}
        placeholder={props.placeholder}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        error={props.error}
      />
      <Button type="submit" className={props.error ? "mb-7 h-11" : "h-11"} disabled={props.busy}>
        {props.busy ? <Loader2 className="animate-spin" /> : null}
        Įrašyti
      </Button>
    </form>
  );
}
