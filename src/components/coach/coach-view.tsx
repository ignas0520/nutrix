"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, Bot, Brain, History, Info, Loader2, MessageSquarePlus, RotateCcw, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { createEventParser, QUICK_ACTIONS, type MemoryItem } from "@/lib/coach";
import type { ChatMessage, ConversationSummary } from "@/server/dal/coach";
import { addMemory, deleteConversation, deleteMemory } from "@/server/actions/coach";
import { Markdown } from "./markdown";
import { confirmDialog } from "@/components/common/confirm-dialog";

interface Props {
  conversationId: string | null;
  initialMessages: ChatMessage[];
  conversations: ConversationSummary[];
  memory: MemoryItem[];
  aiConfigured: boolean;
}

/**
 * POST one coach turn and read the NDJSON stream. Reports the full text so
 * far on every delta (a fallback "reset" restarts it). Resolves with the
 * final answer, or throws a user-facing error message.
 */
async function streamCoachTurn(
  body: { conversationId: string | null; message: string },
  on: { onConversation: (id: string) => void; onText: (fullText: string) => void },
): Promise<{ messageId: string; text: string }> {
  const res = await fetch("/api/coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversationId: body.conversationId ?? undefined, message: body.message }),
  });
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error ?? "Nepavyko gauti atsakymo.");
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = createEventParser();
  let text = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    for (const e of parse(chunk.value)) {
      if (e.type === "meta") on.onConversation(e.conversationId);
      else if (e.type === "delta") {
        text += e.text;
        on.onText(text);
      } else if (e.type === "reset") {
        text = "";
        on.onText("");
      } else if (e.type === "done") return { messageId: e.messageId, text };
      else if (e.type === "error") throw new Error(e.message);
    }
  }
  throw new Error("Ryšys nutrūko. Bandykite dar kartą.");
}

const fmtWhen = (iso: string) => new Intl.DateTimeFormat("lt-LT", { month: "short", day: "numeric", timeZone: "Europe/Vilnius" }).format(new Date(iso));

export function CoachView({ conversationId: initialId, initialMessages, conversations, memory, aiConfigured }: Props) {
  const router = useRouter();
  const [conversationId, setConversationId] = useState(initialId);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; question: string } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const busy = streaming !== null;
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, streaming]);

  const send = async (question: string) => {
    const q = question.trim();
    if (!q || busy || !aiConfigured) return;
    setError(null);
    setDraft("");
    setMessages((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: q, createdAt: new Date().toISOString() }]);
    setStreaming("");
    try {
      const { messageId, text } = await streamCoachTurn({ conversationId, message: q }, {
        onConversation: (id) => {
          if (!conversationId) {
            setConversationId(id);
            window.history.replaceState(null, "", `/coach?c=${id}`);
          }
        },
        onText: (full) => setStreaming(full),
      });
      setMessages((m) => [...m, { id: messageId || `a-${Date.now()}`, role: "assistant", content: text, createdAt: new Date().toISOString() }]);
      router.refresh(); // updates the conversation list
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : "Nepavyko gauti atsakymo.", question: q });
    } finally {
      setStreaming(null);
      inputRef.current?.focus();
    }
  };

  const empty = messages.length === 0 && !busy;

  return (
    <div className="flex gap-6">
      {/* Desktop conversation list */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <ConversationList conversations={conversations} activeId={conversationId} />
      </aside>

      <div className="flex min-h-[calc(100dvh-14rem)] min-w-0 flex-1 flex-col">
        <div className="mb-4 flex items-center gap-2">
          <Button variant="secondary" size="sm" className="lg:hidden" onClick={() => setHistoryOpen(true)}>
            <History />
            Pokalbiai
          </Button>
          <Button variant="secondary" size="sm" asChild>
            <Link href="/coach">
              <MessageSquarePlus />
              Naujas
            </Link>
          </Button>
          <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setMemoryOpen(true)}>
            <Brain />
            Atmintis{memory.length ? ` (${memory.length})` : ""}
          </Button>
        </div>

        {!aiConfigured ? (
          <p className="mb-4 flex gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            AI dar nesukonfigūruotas: serveryje nėra AI rakto (GEMINI_API_KEY arba ANTHROPIC_API_KEY). Ankstesnius pokalbius galite peržiūrėti, bet naujų klausimų siųsti negalima.
          </p>
        ) : null}

        <div className="flex-1 space-y-4" aria-live="polite">
          {empty ? (
            <div className="space-y-5 py-6 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary/15 text-primary">
                <Bot className="size-7" aria-hidden />
              </div>
              <div className="space-y-1">
                <p className="text-lg font-semibold">Ko norėtumėte paklausti?</p>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">
                  Treneris mato jūsų mitybos, aktyvumo, treniruočių, svorio ir apklausų įrašus. Jis remiasi tik jais – jei duomenų trūksta, taip ir pasakys.
                </p>
              </div>
              <div className="mx-auto grid max-w-lg grid-cols-2 gap-2 text-left sm:grid-cols-3">
                {QUICK_ACTIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    disabled={!aiConfigured}
                    onClick={() => send(a.prompt)}
                    className="rounded-2xl bg-card p-3 text-sm ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => <Bubble key={m.id} role={m.role} text={m.content} />)
          )}
          {streaming !== null ? (
            streaming ? (
              <Bubble role="assistant" text={streaming} live />
            ) : (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Peržiūrimi jūsų duomenys…
              </div>
            )
          ) : null}
          {error ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-destructive/10 px-4 py-3 text-sm">
              <span className="flex-1 text-destructive">{error.message}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setMessages((m) => (m.at(-1)?.role === "user" && m.at(-1)?.content === error.question ? m.slice(0, -1) : m));
                  void send(error.question);
                }}
              >
                <RotateCcw />
                Bandyti dar kartą
              </Button>
            </div>
          ) : null}
          <div ref={endRef} />
        </div>

        {/* Composer: sits above the mobile bottom nav */}
        <div className="sticky bottom-0 z-20 mt-4 -mb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+2rem)] space-y-2 bg-background pt-2 pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+0.75rem)] md:mb-0 md:pb-4">
          {!empty ? (
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
              {QUICK_ACTIONS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={busy || !aiConfigured}
                  onClick={() => send(a.prompt)}
                  className="h-8 shrink-0 rounded-full bg-muted px-3 text-xs outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
                >
                  {a.label}
                </button>
              ))}
            </div>
          ) : null}
          <form
            className="flex items-end gap-2 rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.08] focus-within:ring-ring/60"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <label htmlFor="coach-input" className="sr-only">
              Klausimas treneriui
            </label>
            <textarea
              id="coach-input"
              ref={inputRef}
              rows={1}
              maxLength={4000}
              disabled={!aiConfigured}
              placeholder={aiConfigured ? "Paklauskite, pvz. ką valgyti vakarienei?" : "AI nesukonfigūruotas"}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
            />
            <Button type="submit" size="icon" className="shrink-0 rounded-full" disabled={busy || !draft.trim() || !aiConfigured} aria-label="Siųsti">
              {busy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
            </Button>
          </form>
          <p className="text-center text-[11px] text-muted-foreground">AI gali klysti. Tai ne medicininė konsultacija.</p>
        </div>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="left" className="w-[85%] bg-card">
          <SheetHeader>
            <SheetTitle>Pokalbiai</SheetTitle>
            <SheetDescription className="sr-only">Ankstesni pokalbiai su treneriu</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <ConversationList conversations={conversations} activeId={conversationId} onNavigate={() => setHistoryOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
      <MemoryDialog open={memoryOpen} onClose={() => setMemoryOpen(false)} memory={memory} />
    </div>
  );
}

function Bubble({ role, text, live }: { role: "user" | "assistant"; text: string; live?: boolean }) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">{text}</p>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
        <Bot className="size-4" aria-hidden />
      </span>
      <div className={cn("min-w-0 max-w-[90%] rounded-3xl rounded-tl-lg bg-card px-4 py-3 text-sm leading-relaxed ring-1 ring-foreground/[0.06]", live && "after:ml-0.5 after:inline-block after:h-4 after:w-1.5 after:animate-pulse after:bg-primary/70 after:align-middle")}>
        <Markdown text={text} />
      </div>
    </div>
  );
}

function ConversationList({ conversations, activeId, onNavigate }: { conversations: ConversationSummary[]; activeId: string | null; onNavigate?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (conversations.length === 0) return <p className="py-4 text-sm text-muted-foreground">Pokalbių dar nėra.</p>;
  return (
    <ul className="space-y-1">
      {conversations.map((c) => (
        <li key={c.id} className="group flex items-center gap-1">
          <Link
            href={`/coach?c=${c.id}`}
            onClick={onNavigate}
            aria-current={c.id === activeId ? "page" : undefined}
            className={cn(
              "min-w-0 flex-1 rounded-xl px-3 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              c.id === activeId && "bg-muted",
            )}
          >
            <span className="block truncate text-sm">{c.title}</span>
            <span className="block text-xs text-muted-foreground">{fmtWhen(c.updatedAt)}</span>
          </Link>
          <button
            type="button"
            aria-label={`Ištrinti pokalbį: ${c.title}`}
            disabled={pending}
            onClick={async () => {
              if (!(await confirmDialog({ title: "Ištrinti šį pokalbį?", confirmLabel: "Ištrinti", destructive: true }))) return;
              start(async () => {
                const res = await deleteConversation(c.id);
                if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                if (c.id === activeId) router.push("/coach");
                else router.refresh();
              });
            }}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground opacity-60 outline-none hover:text-destructive focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 group-hover:opacity-100"
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function MemoryDialog({ open, onClose, memory }: { open: boolean; onClose: () => void; memory: MemoryItem[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ką treneris apie jus žino</DialogTitle>
          <DialogDescription>Ilgalaikiai pageidavimai, į kuriuos treneris atsižvelgia kiekviename pokalbyje. Juos valdote jūs.</DialogDescription>
        </DialogHeader>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await addMemory(text);
              if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
              toast.success(res.message ?? "Įsiminta.");
              setText("");
            });
          }}
        >
          <label htmlFor="mem-input" className="sr-only">
            Naujas atminties įrašas
          </label>
          <Input id="mem-input" maxLength={200} placeholder="pvz. Treniruojuosi rytais prieš mokyklą" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={pending || !text.trim()}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Pridėti
          </Button>
        </form>
        {memory.length === 0 ? (
          <p className="text-sm text-muted-foreground">Kol kas tuščia. Profilio duomenis (tikslus, mitybos pasirinkimus, alergijas) treneris mato ir be to.</p>
        ) : (
          <ul className="space-y-2">
            {memory.map((m) => (
              <li key={m.id} className="flex items-start gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
                <span className="flex-1">{m.text}</span>
                <button
                  type="button"
                  aria-label={`Pamiršti: ${m.text}`}
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const res = await deleteMemory(m.id);
                      if (res.status === "error") toast.error(res.message ?? "Nepavyko.");
                    })
                  }
                  className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
