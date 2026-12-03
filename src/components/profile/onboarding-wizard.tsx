"use client";

import { useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { ONBOARDING_STEPS, validateStep, type ProfileInput } from "@/lib/validation/profile";
import { saveProfile } from "@/server/actions/profile";
import { ProfileFields, type Errors } from "./profile-fields";

const INTRO: Record<string, string> = {
  about: "Pradėkime nuo pagrindų. Visus duomenis vėliau galėsite pakeisti nustatymuose.",
  body: "Šie duomenys padeda sekti progresą. Svoris išsaugomas kaip pirmas įrašas.",
  activity: "Kaip judate įprastą dieną?",
  goals: "Ką norėtumėte pasiekti?",
  allergies: "Paskutinis žingsnis.",
};

export function OnboardingWizard({
  initial,
  today,
  preview = false,
}: {
  initial: Partial<ProfileInput>;
  today: string;
  /** Dev design preview: walk through steps without saving. */
  preview?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Partial<ProfileInput>>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const current = ONBOARDING_STEPS[step]!;
  const last = step === ONBOARDING_STEPS.length - 1;

  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const next = () => {
    const stepErrors = validateStep(step, values, today);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    if (!last) {
      setStep((s) => s + 1);
      window.scrollTo({ top: 0 });
      return;
    }
    if (preview) return;
    setFormError(null);
    startTransition(async () => {
      const res = await saveProfile(values, "onboarding");
      // On success the action redirects; we only get here on error.
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.message ?? "Nepavyko išsaugoti.");
        const firstBad = ONBOARDING_STEPS.findIndex((s) =>
          (s.fields as readonly string[]).some((f) => res.fieldErrors?.[f]),
        );
        if (firstBad >= 0) setStep(firstBad);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <ol className="flex gap-1.5" aria-label="Žingsniai">
          {ONBOARDING_STEPS.map((s, i) => (
            <li
              key={s.id}
              aria-current={i === step ? "step" : undefined}
              className={cn("h-1 flex-1 rounded-full bg-muted transition-colors", i <= step && "bg-primary")}
            >
              <span className="sr-only">
                {i + 1}. {s.title}
              </span>
            </li>
          ))}
        </ol>
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">
            {step + 1} iš {ONBOARDING_STEPS.length}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">{current.title}</h1>
          <p className="text-sm text-muted-foreground">{INTRO[current.id]}</p>
        </div>
      </div>

      {formError ? <ErrorState title={formError} /> : null}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          next();
        }}
        className="space-y-6"
      >
        <div className="rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
          <ProfileFields step={current.id} values={values} set={set} errors={errors} today={today} />
        </div>

        <div className="flex gap-3">
          {step > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                setErrors({});
                setStep((s) => s - 1);
              }}
              disabled={pending}
            >
              <ArrowLeft />
              Atgal
            </Button>
          ) : null}
          <Button type="submit" size="lg" className="flex-1" disabled={pending || (preview && last)}>
            {pending ? (
              <>
                <Loader2 className="animate-spin" aria-hidden />
                Išsaugoma…
              </>
            ) : last ? (
              preview ? "Peržiūra – neišsaugoma" : "Baigti"
            ) : (
              <>
                Toliau
                <ArrowRight />
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
