import { AuthCard } from "@/components/auth/auth-card";
import { UpdatePasswordForm } from "@/components/auth/auth-forms";
import { requireUser } from "@/server/auth";

export const metadata = { title: "Naujas slaptažodis" };

/** Reached from the reset email (the callback signs the user in first). */
export default async function UpdatePasswordPage() {
  await requireUser();
  return (
    <AuthCard title="Naujas slaptažodis" description="Įveskite naują slaptažodį savo paskyrai.">
      <UpdatePasswordForm />
    </AuthCard>
  );
}
