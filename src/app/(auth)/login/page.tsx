import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignInForm } from "@/components/auth/auth-forms";
import { ErrorState } from "@/components/common/states";
import { safeNext } from "@/lib/validation/auth";

export const metadata = { title: "Prisijungimas" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? safeNext(sp.next) : undefined;
  const linkError = sp.error === "link";
  return (
    <AuthCard
      title="Prisijungimas"
      description="Sveiki sugrįžę į NUTRIX."
      footer={
        <>
          Neturite paskyros?{" "}
          <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
            Registruotis
          </Link>
        </>
      }
    >
      <div className="space-y-5">
        {linkError ? (
          <ErrorState
            title="Nuoroda negalioja arba baigėsi jos galiojimas."
            body="Nuorodą reikia atidaryti toje pačioje naršyklėje, kurioje ją užsakėte. Pabandykite dar kartą."
          />
        ) : null}
        <SignInForm next={next} />
      </div>
    </AuthCard>
  );
}
