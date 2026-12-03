"use client";

import { useSyncExternalStore } from "react";
import { CheckCircle2, Download, Share, SquarePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useInstallPrompt, usePlatform } from "./pwa-client";

const IosSteps = () => (
  <ol className="space-y-2.5 text-sm">
    <li className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">1</span>
      <span>
        Atidarykite NUTRIX <b className="font-medium">Safari</b> naršyklėje ir bakstelėkite <Share className="inline size-4 align-[-3px]" aria-label="Bendrinti" />{" "}
        „Bendrinti“.
      </span>
    </li>
    <li className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">2</span>
      <span>
        Pasirinkite <SquarePlus className="inline size-4 align-[-3px]" aria-hidden /> „Į pradžios ekraną“ (angl. „Add to Home Screen“). Jei nematote – slinkite meniu žemyn.
      </span>
    </li>
    <li className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">3</span>
      <span>Bakstelėkite „Pridėti“. NUTRIX atsidarys per visą ekraną, kaip programėlė.</span>
    </li>
  </ol>
);

/** Settings card: real install button where the browser offers one, step-by-step guidance on iPhone. */
export function InstallCard() {
  const platform = usePlatform();
  const { canPrompt, prompt } = useInstallPrompt();
  if (platform === null) return null;

  return (
    <section aria-labelledby="sec-install" className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
      <div className="space-y-1">
        <h2 id="sec-install" className="text-base font-semibold">
          Programėlė telefone
        </h2>
        <p className="text-sm text-muted-foreground">
          Įdiegta NUTRIX atsidaro iš pradžios ekrano, be naršyklės juostų. Be ryšio galima įrašyti vandenį, žingsnius ir svorį.
        </p>
      </div>
      {platform === "standalone" ? (
        <p className="flex items-center gap-2 text-sm">
          <CheckCircle2 className="size-4 text-primary" aria-hidden />
          NUTRIX įdiegta ir atidaryta kaip programėlė.
        </p>
      ) : canPrompt ? (
        <Button
          onClick={async () => {
            const outcome = await prompt();
            if (outcome === "accepted") toast.success("NUTRIX įdiegta.");
          }}
        >
          <Download />
          Įdiegti programėlę
        </Button>
      ) : platform === "ios" ? (
        <IosSteps />
      ) : (
        <p className="text-sm text-muted-foreground">
          Naršyklės meniu pasirinkite „Įdiegti programą“ arba „Pridėti prie pradžios ekrano“. iPhone telefone naudokite Safari.
        </p>
      )}
    </section>
  );
}

const DISMISS_KEY = "nutrix:installHintDismissed";
const hintListeners = new Set<() => void>();
const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
};

/** Dashboard hint on iPhone/iPad Safari when not installed yet; dismissible. */
export function IosInstallHint({ className }: { className?: string }) {
  const platform = usePlatform();
  const dismissed = useSyncExternalStore(
    (l) => {
      hintListeners.add(l);
      return () => hintListeners.delete(l);
    },
    readDismissed,
    () => true,
  );
  if (platform !== "ios" || dismissed) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* ignore */
    }
    hintListeners.forEach((l) => l());
  };
  return (
    <section aria-labelledby="ios-hint" className={cn("relative space-y-3 rounded-2xl bg-card p-4 pr-12 ring-1 ring-foreground/[0.06]", className)}>
      <h2 id="ios-hint" className="text-sm font-medium">
        Įsidiekite NUTRIX į pradžios ekraną
      </h2>
      <IosSteps />
      <Button size="icon" variant="ghost" className="absolute top-2 right-2 size-9 text-muted-foreground" onClick={dismiss} aria-label="Nerodyti">
        <X className="size-4" />
      </Button>
    </section>
  );
}
