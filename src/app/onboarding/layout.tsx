import { Logo } from "@/components/layout/logo";
import { SignOutButton } from "@/components/layout/sign-out-button";

export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pt-safe pb-safe">
      <header className="flex w-full max-w-lg items-center justify-between py-5">
        <Logo />
        <SignOutButton className="w-auto" />
      </header>
      <main className="w-full max-w-lg flex-1 pb-12">{children}</main>
    </div>
  );
}
