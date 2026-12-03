"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common/states";
import { ONBOARDING_STEPS, makeProfileSchema, type ProfileInput } from "@/lib/validation/profile";
import { saveProfile } from "@/server/actions/profile";
import { ProfileFields, type Errors } from "./profile-fields";

const SECTION_TITLES: Record<string, string> = {
  about: "Profilis",
  body: "Kūnas",
  activity: "Aktyvumas",
  goals: "Tikslai ir mityba",
  allergies: "Alergijos",
};

export function SettingsForm({ initial, today }: { initial: ProfileInput; today: string }) {
  const [values, setValues] = useState<Partial<ProfileInput>>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setDirty(true);
  };

  const submit = () => {
    const r = makeProfileSchema(today).safeParse(values);
    if (!r.success) {
      const errs: Errors = {};
      for (const i of r.error.issues) errs[String(i.path[0])] ??= i.message;
      setErrors(errs);
      setFormError("Patikrinkite pažymėtus laukus.");
      return;
    }
    setFormError(null);
    startTransition(async () => {
      const res = await saveProfile(values, "settings");
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.message ?? "Nepavyko išsaugoti.");
        return;
      }
      setDirty(false);
      toast.success(res.message ?? "Išsaugota.");
    });
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-6"
    >
      {formError ? <ErrorState title={formError} /> : null}
      {ONBOARDING_STEPS.map((s) => (
        <section key={s.id} aria-labelledby={`sec-${s.id}`} className="rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
          <h2 id={`sec-${s.id}`} className="mb-5 text-base font-semibold">
            {SECTION_TITLES[s.id]}
          </h2>
          <ProfileFields step={s.id} values={values} set={set} errors={errors} today={today} />
        </section>
      ))}
      {/* Sticky save bar: above the mobile bottom nav, at the page bottom on desktop */}
      <div className="sticky bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+0.75rem)] z-20 md:bottom-4">
        <Button type="submit" size="lg" className="w-full shadow-lg shadow-black/40" disabled={pending || !dirty}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" aria-hidden />
              Išsaugoma…
            </>
          ) : dirty ? (
            "Išsaugoti pakeitimus"
          ) : (
            "Pakeitimų nėra"
          )}
        </Button>
      </div>
    </form>
  );
}
