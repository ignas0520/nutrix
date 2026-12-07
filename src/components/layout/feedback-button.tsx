"use client";

import { useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { Bug, Lightbulb, Loader2, MessageSquareText, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { sendFeedback } from "@/server/actions/feedback";

const KINDS = [
  { id: "bug", label: "Klaida", icon: Bug, placeholder: "Kas neveikė? Ką darėte prieš tai? Pvz. „nuskenavus jogurtą rodė 0 kcal“" },
  { id: "idea", label: "Idėja", icon: Lightbulb, placeholder: "Ko trūksta ar ką padaryti patogiau?" },
  { id: "other", label: "Kita", icon: MessageCircle, placeholder: "Parašykite, ką norite pasakyti." },
] as const;
type Kind = (typeof KINDS)[number]["id"];

/** "Kažkas neveikia?" — sends a message with the current page so problems are easy to find. */
export function FeedbackButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
          className,
        )}
      >
        <MessageSquareText className="size-5" aria-hidden />
        Atsiliepimas / klaida
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] rounded-3xl sm:max-w-md">{open ? <FeedbackForm onDone={() => setOpen(false)} /> : null}</DialogContent>
      </Dialog>
    </>
  );
}

function FeedbackForm({ onDone }: { onDone: () => void }) {
  const pathname = usePathname();
  const [kind, setKind] = useState<Kind>("bug");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const current = KINDS.find((k) => k.id === kind)!;
  return (
    <>
      <DialogHeader>
        <DialogTitle>Kažkas neveikia ar turite idėją?</DialogTitle>
        <DialogDescription>Kartu išsiųsime, kuriame puslapyje esate ({pathname}). Jokių kitų duomenų nesiunčiame.</DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            let res;
            try {
              res = await sendFeedback({ kind, message, page: pathname, userAgent: navigator.userAgent.slice(0, 300) });
            } catch {
              return void toast.error("Nėra ryšio. Bandykite dar kartą.");
            }
            if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
            toast.success(res.message ?? "Ačiū!");
            onDone();
          });
        }}
      >
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Tipas">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={cn(
                "flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                kind === k.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent",
              )}
            >
              <k.icon className="size-4" aria-hidden />
              {k.label}
            </button>
          ))}
        </div>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          rows={5}
          placeholder={current.placeholder}
          aria-label="Žinutė"
          className="w-full resize-none rounded-xl border border-input bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm"
        />
        <Button type="submit" size="lg" className="w-full" disabled={pending || message.trim().length < 3}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Siųsti
        </Button>
      </form>
    </>
  );
}
