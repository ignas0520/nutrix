"use client";

import { useActionState } from "react";
import Link from "next/link";
import { initialFormState } from "@/lib/validation/auth";
import { requestPasswordReset, signIn, signUp, updatePassword } from "@/server/actions/auth";
import { Field, FormMessage, PasswordField, SubmitButton } from "./form-parts";

const PASSWORD_HINT = "Bent 8 simboliai, bent viena raidė ir vienas skaičius.";

export function SignInForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signIn, initialFormState);
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field
        label="El. paštas"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        label="Slaptažodis"
        name="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />
      <div className="-mt-2 flex justify-end">
        <Link href="/reset-password" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Pamiršote slaptažodį?
        </Link>
      </div>
      <SubmitButton pendingLabel="Jungiamasi…">Prisijungti</SubmitButton>
    </form>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState(signUp, initialFormState);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      <Field
        label="El. paštas"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        label="Slaptažodis"
        name="password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        label="Pakartokite slaptažodį"
        name="confirm"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirm}
      />
      <SubmitButton pendingLabel="Kuriama paskyra…">Sukurti paskyrą</SubmitButton>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action] = useActionState(requestPasswordReset, initialFormState);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      <Field
        label="El. paštas"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton pendingLabel="Siunčiama…">Siųsti atkūrimo nuorodą</SubmitButton>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action] = useActionState(updatePassword, initialFormState);
  return (
    <form action={action} className="space-y-5" noValidate>
      <FormMessage state={state} />
      <PasswordField
        label="Naujas slaptažodis"
        name="password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        error={state.fieldErrors?.password}
      />
      <PasswordField
        label="Pakartokite naują slaptažodį"
        name="confirm"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirm}
      />
      <SubmitButton pendingLabel="Išsaugoma…">Išsaugoti slaptažodį</SubmitButton>
    </form>
  );
}
