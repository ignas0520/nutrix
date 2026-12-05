import { PageHeader } from "@/components/common/page-header";
import { CoachView } from "@/components/coach/coach-view";
import { TargetsButton } from "@/components/dashboard/targets-dialog";
import { getConversationMessages, getMemory, listConversations } from "@/server/dal/coach";
import { isAiConfigured } from "@/server/ai";
import { uuid } from "@/lib/validation/nutrition";
import { t } from "@/i18n";

export const metadata = { title: t("nav.coach") };

export default async function CoachPage({ searchParams }: PageProps<"/coach">) {
  const sp = await searchParams;
  const requested = typeof sp.c === "string" && uuid.safeParse(sp.c).success ? sp.c : null;
  const [conversations, memory] = await Promise.all([listConversations(), getMemory()]);
  // Only open conversations that belong to the user (RLS also enforces this).
  const conversationId = requested && conversations.some((c) => c.id === requested) ? requested : null;
  const messages = conversationId ? await getConversationMessages(conversationId) : [];
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <PageHeader title={t("nav.coach")} description="Klauskite apie mitybą, aktyvumą, treniruotes ir atsistatymą." />
      <TargetsButton label="Sukurti dienos orientyrus pagal mano duomenis" variant="secondary" className="w-full sm:w-auto" />
      <CoachView
        key={conversationId ?? "new"}
        conversationId={conversationId}
        initialMessages={messages}
        conversations={conversations}
        memory={memory}
        aiConfigured={isAiConfigured()}
      />
    </div>
  );
}
