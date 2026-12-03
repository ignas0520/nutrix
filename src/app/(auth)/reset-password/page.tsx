import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetRequestForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Slaptažodžio atkūrimas" };

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Slaptažodžio atkūrimas"
      description="Įveskite el. paštą ir atsiųsime nuorodą naujam slaptažodžiui nustatyti."
      footer={
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Grįžti į prisijungimą
        </Link>
      }
    >
      <ResetRequestForm />
    </AuthCard>
  );
}
