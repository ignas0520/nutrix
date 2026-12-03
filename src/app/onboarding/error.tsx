"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common/states";

/** Shown instead of a raw error when loading a page's data fails. */
export default function OnboardingError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-lg space-y-4 py-10">
      <ErrorState
        title="Nepavyko įkelti duomenų."
        body="Patikrinkite interneto ryšį ir bandykite dar kartą. Jei klaida kartojasi, atsijunkite ir prisijunkite iš naujo."
      />
      <Button onClick={reset} variant="secondary">
        <RotateCcw />
        Bandyti dar kartą
      </Button>
      {error.digest ? <p className="tabular text-xs text-muted-foreground">Klaidos kodas: {error.digest}</p> : null}
    </div>
  );
}
