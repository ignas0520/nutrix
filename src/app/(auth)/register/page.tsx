import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Registracija" };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Sukurkite paskyrą"
      description="Jūsų duomenys matomi tik jums."
      footer={
        <>
          Jau turite paskyrą?{" "}
          <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
            Prisijungti
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
