import { z } from "zod";

const email = z
  .string({ error: "Įveskite el. pašto adresą." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Įveskite el. pašto adresą." })
  .pipe(z.email({ error: "Neteisingas el. pašto adresas." }).max(254));

// bcrypt (used by Supabase Auth) only reads the first 72 bytes.
const newPassword = z
  .string({ error: "Įveskite slaptažodį." })
  .min(8, { error: "Slaptažodis turi būti bent 8 simbolių." })
  .max(72, { error: "Slaptažodis per ilgas (daugiausia 72 simboliai)." })
  .refine((p) => /[A-Za-zĄČĘĖĮŠŲŪŽąčęėįšųūž]/.test(p) && /\d/.test(p), {
    error: "Slaptažodyje turi būti bent viena raidė ir vienas skaičius.",
  });

export const signInSchema = z.object({
  email,
  password: z.string({ error: "Įveskite slaptažodį." }).min(1, { error: "Įveskite slaptažodį." }).max(72),
});

export const signUpSchema = z
  .object({ email, password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], error: "Slaptažodžiai nesutampa." });

export const resetRequestSchema = z.object({ email });

export const updatePasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], error: "Slaptažodžiai nesutampa." });

export type FieldErrors = Partial<Record<string, string>>;

export interface FormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  /** Echo of non-secret fields so the form keeps them after a failed submit. */
  values?: { email?: string };
}

export const initialFormState: FormState = { status: "idle" };

/** First error message per field. */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/**
 * Only allow same-site relative redirects ("/dashboard"), never
 * "//evil.com", "https://…" or "/\evil.com" (open-redirect protection).
 */
export function safeNext(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(next)) return fallback;
  return next;
}

/** Map Supabase Auth error codes to Lithuanian, without leaking whether an account exists. */
export function authErrorMessage(code: string | undefined, status?: number): string {
  switch (code) {
    case "invalid_credentials":
      return "Neteisingas el. paštas arba slaptažodis.";
    case "email_not_confirmed":
      return "El. paštas dar nepatvirtintas. Patikrinkite pašto dėžutę ir paspauskite patvirtinimo nuorodą.";
    case "weak_password":
      return "Slaptažodis per silpnas. Pasirinkite ilgesnį arba sudėtingesnį.";
    case "same_password":
      return "Naujas slaptažodis turi skirtis nuo senojo.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Per daug bandymų. Palaukite kelias minutes ir bandykite dar kartą.";
    case "signup_disabled":
      return "Registracija šiuo metu išjungta.";
    case "session_not_found":
    case "refresh_token_not_found":
      return "Sesija baigėsi. Prisijunkite iš naujo.";
    default:
      if (status === 429) return "Per daug bandymų. Palaukite kelias minutes ir bandykite dar kartą.";
      return "Nepavyko. Bandykite dar kartą.";
  }
}
