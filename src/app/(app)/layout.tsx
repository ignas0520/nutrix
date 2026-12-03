import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { getProfile } from "@/server/dal/profile";
import { OutboxProvider } from "@/components/pwa/outbox-provider";
import { OutboxStatus } from "@/components/pwa/outbox-status";

/**
 * Every page in this group needs a verified user (getProfile → requireUser)
 * with onboarding completed. The proxy redirects early; RLS guards the data.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { profile, email } = await getProfile();
  if (!profile.onboarding_completed_at) redirect("/onboarding");
  const signOut = <SignOutButton email={email} />;
  return (
    <OutboxProvider userId={profile.id}>
      <AppShell sidebarFooter={signOut} moreFooter={signOut}>
        <OutboxStatus />
        {children}
      </AppShell>
    </OutboxProvider>
  );
}
