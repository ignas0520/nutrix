"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { confirmDialog } from "@/components/common/confirm-dialog";

export function ConfirmDemo() {
  const [answer, setAnswer] = useState<string>("—");
  return (
    <div className="space-y-4">
      <Button
        variant="destructive"
        onClick={async () => {
          const ok = await confirmDialog({ title: "Ištrinti receptą?", body: "Dienoraščio įrašai liks.", confirmLabel: "Ištrinti", destructive: true });
          setAnswer(ok ? "patvirtinta" : "atšaukta");
        }}
      >
        Ištrinti (demo)
      </Button>
      <p className="text-sm text-muted-foreground">Atsakymas: {answer}</p>
    </div>
  );
}
