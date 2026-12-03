import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { CoachView } from "@/components/coach/coach-view";
import { toVilniusDate } from "@/lib/date";
import type { ChatMessage, ConversationSummary } from "@/server/dal/coach";

export const metadata = { title: "Trenerio peržiūra" };

/**
 * Dev-only layout check. The assistant text below is a hand-written SAMPLE,
 * not model output. ?state=empty for a new chat, ?ai=1 to enable the composer
 * (sending without a session exercises the error path).
 */
export default async function CoachPreview({ searchParams }: PageProps<"/design/coach">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const today = toVilniusDate();
  const conversations: ConversationSummary[] = [
    { id: "00000000-0000-4000-8000-000000000001", title: "Išanalizuok mano šiandienos mitybą", updatedAt: `${today}T10:00:00.000Z` },
    { id: "00000000-0000-4000-8000-000000000002", title: "Kodėl neprogresuoju krūtinės pratimuose?", updatedAt: `${today}T08:00:00.000Z` },
  ];
  const messages: ChatMessage[] =
    sp.state === "empty"
      ? []
      : [
          { id: "m1", role: "user", content: "Išanalizuok mano šiandienos mitybą. Ko gali trūkti?", createdAt: `${today}T09:59:00.000Z` },
          {
            id: "m2",
            role: "assistant",
            content:
              "(Pavyzdinis tekstas peržiūrai)\n\n## Šiandien\nĮrašyta **3 valgiai**: avižiniai dribsniai, jogurtas ir vištiena su ryžiais.\n\n- Baltymai: 98 g – gerai paskirstyti per dieną.\n- Skaidulos: 19 g – šiek tiek mažiau, nei įprastai rekomenduojama.\n- Daržovių šiandien neįrašyta.\n\nKą galėtumėte pridėti:\n1. Porciją daržovių prie vakarienės.\n2. Obuolį ar uogų užkandžiui.\n\nAr vakarienę jau planuojate, ar pasiūlyti kelis variantus?",
            createdAt: `${today}T10:00:00.000Z`,
          },
        ];
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-4">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="AI treneris" />
        <CoachView
          conversationId={sp.state === "empty" ? null : conversations[0]!.id}
          initialMessages={messages}
          conversations={conversations}
          memory={[{ id: "x1", text: "Treniruojuosi rytais prieš mokyklą", createdAt: `${today}T07:00:00.000Z` }]}
          aiConfigured={sp.ai === "1"}
        />
      </div>
    </AppShell>
  );
}
