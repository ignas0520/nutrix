"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";
import {
  authErrorMessage,
  resetRequestSchema,
  safeNext,
  signInSchema,
  signUpSchema,
  toFieldErrors,
  updatePasswordSchema,
  type FormState,
} from "@/lib/validation/auth";

/** Absolute origin for email links. Prefer the configured site URL. */
async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: str(formData, "email"), password: str(formData, "password") });
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values: { email: str(formData, "email") } };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return { status: "error", message: authErrorMessage(error.code, error.status), values: { email: parsed.data.email } };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    email: str(formData, "email"),
    password: str(formData, "password"),
    confirm: str(formData, "confirm"),
  });
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values: { email: str(formData, "email") } };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/dashboard` },
  });
  if (error) {
    return { status: "error", message: authErrorMessage(error.code, error.status), values: { email: parsed.data.email } };
  }
  // With email confirmation off, Supabase returns a session straight away.
  if (data.session) redirect("/dashboard");
  // With confirmation on, Supabase returns the same response whether or not the
  // address is already registered, so this message never reveals that.
  return {
    status: "success",
    message: `Išsiuntėme patvirtinimo nuorodą adresu ${parsed.data.email}. Atidarykite laišką ir paspauskite nuorodą, kad baigtumėte registraciją.`,
  };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetRequestSchema.safeParse({ email: str(formData, "email") });
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values: { email: str(formData, "email") } };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/update-password`,
  });
  // Rate limits are worth reporting; anything else gets the neutral message
  // so the form can't be used to discover which emails have accounts.
  if (error && (error.status === 429 || error.code?.startsWith("over_"))) {
    return { status: "error", message: authErrorMessage(error.code, error.status), values: { email: parsed.data.email } };
  }
  return {
    status: "success",
    message: "Jei šiuo adresu yra paskyra, išsiuntėme slaptažodžio atkūrimo nuorodą. Patikrinkite pašto dėžutę.",
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = updatePasswordSchema.safeParse({ password: str(formData, "password"), confirm: str(formData, "confirm") });
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { status: "error", message: authErrorMessage("session_not_found") };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: authErrorMessage(error.code, error.status) };
  redirect("/dashboard?password=updated");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
