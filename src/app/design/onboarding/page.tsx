import { notFound } from "next/navigation";
import { OnboardingWizard } from "@/components/profile/onboarding-wizard";
import { toVilniusDate } from "@/lib/date";

export const metadata = { title: "Onboarding peržiūra" };

/** Dev-only: walk the wizard without an account. The last step cannot save. */
export default function OnboardingPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-8">
      <OnboardingWizard initial={{ sex: "unspecified", goals: [], dietaryPreferences: [], allergies: [] }} today={toVilniusDate()} preview />
    </main>
  );
}
