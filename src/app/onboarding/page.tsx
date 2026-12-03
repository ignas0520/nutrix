import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/profile/onboarding-wizard";
import { getProfile, toFormValues } from "@/server/dal/profile";
import { toVilniusDate } from "@/lib/date";

export const metadata = { title: "Pradžia" };

export default async function OnboardingPage() {
  const data = await getProfile();
  if (data.profile.onboarding_completed_at) redirect("/dashboard");
  return <OnboardingWizard initial={toFormValues(data)} today={toVilniusDate()} />;
}
