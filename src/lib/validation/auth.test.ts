import { describe, expect, it } from "vitest";
import { authErrorMessage, resetRequestSchema, safeNext, signInSchema, signUpSchema, toFieldErrors, updatePasswordSchema } from "./auth";

describe("auth validation", () => {
  it("normalises email", () => {
    const r = signInSchema.safeParse({ email: "  Jonas@Example.LT ", password: "x" });
    expect(r.success && r.data.email).toBe("jonas@example.lt");
  });

  it("rejects bad email and empty password with Lithuanian messages", () => {
    const r = signInSchema.safeParse({ email: "nope", password: "" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const f = toFieldErrors(r.error);
      expect(f.email).toBe("Neteisingas el. pašto adresas.");
      expect(f.password).toBe("Įveskite slaptažodį.");
    }
  });

  it("enforces password strength and confirmation on sign-up", () => {
    const short = signUpSchema.safeParse({ email: "a@b.lt", password: "abc1", confirm: "abc1" });
    expect(!short.success && toFieldErrors(short.error).password).toMatch(/8 simbolių/);
    const noDigit = signUpSchema.safeParse({ email: "a@b.lt", password: "abcdefgh", confirm: "abcdefgh" });
    expect(!noDigit.success && toFieldErrors(noDigit.error).password).toMatch(/skaičius/);
    const mismatch = signUpSchema.safeParse({ email: "a@b.lt", password: "slaptas123", confirm: "slaptas124" });
    expect(!mismatch.success && toFieldErrors(mismatch.error).confirm).toBe("Slaptažodžiai nesutampa.");
    expect(signUpSchema.safeParse({ email: "a@b.lt", password: "Žalias2026", confirm: "Žalias2026" }).success).toBe(true);
  });

  it("rejects passwords longer than bcrypt's 72-byte limit", () => {
    const long = "a1".repeat(40);
    expect(updatePasswordSchema.safeParse({ password: long, confirm: long }).success).toBe(false);
  });

  it("empty email asks for an email rather than calling it invalid", () => {
    const r = signInSchema.safeParse({ email: "  ", password: "x" });
    expect(!r.success && toFieldErrors(r.error).email).toBe("Įveskite el. pašto adresą.");
  });

  it("reset request only needs a valid email", () => {
    expect(resetRequestSchema.safeParse({ email: "a@b.lt" }).success).toBe(true);
  });
});

describe("safeNext (open-redirect protection)", () => {
  it.each([
    ["/nutrition", "/nutrition"],
    ["/coach?x=1", "/coach?x=1"],
    ["//evil.com", "/dashboard"],
    ["/\\evil.com", "/dashboard"],
    ["https://evil.com", "/dashboard"],
    ["javascript:alert(1)", "/dashboard"],
    ["/x\r\nSet-Cookie:a", "/dashboard"],
    [null, "/dashboard"],
  ])("%s -> %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});

describe("auth error messages", () => {
  it("does not reveal whether an account exists", () => {
    expect(authErrorMessage("invalid_credentials")).toBe("Neteisingas el. paštas arba slaptažodis.");
    expect(authErrorMessage("user_not_found")).toBe("Nepavyko. Bandykite dar kartą.");
  });
  it("handles rate limits", () => {
    expect(authErrorMessage(undefined, 429)).toMatch(/Per daug/);
  });
});
