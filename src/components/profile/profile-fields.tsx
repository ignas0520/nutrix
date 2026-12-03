"use client";

import { useId, useState } from "react";
import { Check, Info, Plus, X } from "lucide-react";
import { Field } from "@/components/auth/form-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { ageOn } from "@/lib/date";
import {
  ACTIVITY_LEVEL_OPTIONS,
  ALLERGEN_OPTIONS,
  DIET_OPTIONS,
  GOAL_OPTIONS,
  SEX_OPTIONS,
} from "@/lib/profile-options";
import { MIN_AGE, type ProfileInput } from "@/lib/validation/profile";

export type StepId = "about" | "body" | "activity" | "goals" | "allergies";
export type Errors = Record<string, string | undefined>;

export interface FieldsProps {
  values: Partial<ProfileInput>;
  set: <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => void;
  errors: Errors;
  today: string;
}

/** Age from the entered birth date, or null while incomplete/invalid. */
export function useAge(dob: string | undefined, today: string): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > today) return null;
  return ageOn(dob, today);
}

export function ProfileFields({ step, ...props }: FieldsProps & { step: StepId }) {
  switch (step) {
    case "about":
      return <AboutFields {...props} />;
    case "body":
      return <BodyFields {...props} />;
    case "activity":
      return <ActivityFields {...props} />;
    case "goals":
      return <GoalFields {...props} />;
    case "allergies":
      return <AllergyFields {...props} />;
  }
}

function AboutFields({ values, set, errors, today }: FieldsProps) {
  const age = useAge(values.dateOfBirth, today);
  return (
    <div className="space-y-5">
      <Field
        label="Vardas arba slapyvardis"
        name="displayName"
        autoComplete="nickname"
        maxLength={60}
        value={String(values.displayName ?? "")}
        onChange={(e) => set("displayName", e.target.value)}
        error={errors.displayName}
      />
      <Field
        label="Gimimo data"
        name="dateOfBirth"
        type="date"
        autoComplete="bday"
        max={today}
        value={String(values.dateOfBirth ?? "")}
        onChange={(e) => set("dateOfBirth", e.target.value)}
        error={errors.dateOfBirth}
        hint={age !== null ? `Amžius: ${age} m.` : `NUTRIX galima naudotis nuo ${MIN_AGE} metų.`}
      />
      {age !== null && age >= MIN_AGE && age < 18 ? <MinorNotice /> : null}
      <ChoiceGroup
        label="Lytis"
        hint="Naudojama tik energijos poreikio įverčiui. Galite nenurodyti."
        options={SEX_OPTIONS}
        value={values.sex ?? "unspecified"}
        onChange={(v) => set("sex", v as ProfileInput["sex"])}
        error={errors.sex}
      />
    </div>
  );
}

export function MinorNotice() {
  return (
    <div role="note" className="flex gap-3 rounded-2xl bg-info/10 p-4 text-sm">
      <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
      <p className="text-muted-foreground">
        <span className="font-medium text-foreground">Jums mažiau nei 18 metų.</span> NUTRIX padės sekti mitybą, judėjimą
        ir treniruotes, bet nenustatys kalorijų ribų ar svorio mažinimo tikslų – augančiam organizmui svarbu gauti pakankamai
        maisto medžiagų. Dėl individualių svorio tikslų geriausia pasitarti su gydytoju ar dietologu.
      </p>
    </div>
  );
}

function BodyFields({ values, set, errors }: FieldsProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4">
        <Field
          label="Ūgis (cm)"
          name="heightCm"
          inputMode="decimal"
          placeholder="175"
          value={String(values.heightCm ?? "")}
          onChange={(e) => set("heightCm", e.target.value)}
          error={errors.heightCm}
        />
        <Field
          label="Svoris (kg)"
          name="weightKg"
          inputMode="decimal"
          placeholder="70,5"
          value={String(values.weightKg ?? "")}
          onChange={(e) => set("weightKg", e.target.value)}
          error={errors.weightKg}
        />
      </div>
      <Field
        label="Riebalų procentas (%)"
        name="bodyFatPct"
        inputMode="decimal"
        placeholder="Neprivaloma"
        value={String(values.bodyFatPct ?? "")}
        onChange={(e) => set("bodyFatPct", e.target.value)}
        error={errors.bodyFatPct}
        hint="Įveskite tik jei žinote (pvz., iš kūno sudėties matavimo). Namų svarstyklių rodmenys būna netikslūs."
      />
    </div>
  );
}

function ActivityFields({ values, set, errors }: FieldsProps) {
  const workouts = values.workoutsPerWeek === undefined || values.workoutsPerWeek === "" ? null : Number(values.workoutsPerWeek);
  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Kasdienis judėjimas</legend>
        <p className="text-xs text-muted-foreground">
          Vertinkite įprastą dieną <span className="text-foreground">be treniruočių</span> – jas įrašysite atskirai.
        </p>
        <div className="grid gap-2" role="radiogroup" aria-invalid={errors.activityLevel ? true : undefined}>
          {ACTIVITY_LEVEL_OPTIONS.map((o) => {
            const selected = values.activityLevel === o.value;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => set("activityLevel", o.value)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl bg-muted p-4 text-left ring-1 ring-transparent transition-colors outline-none",
                  "hover:bg-accent focus-visible:ring-ring",
                  selected && "bg-primary/10 ring-primary/60",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-input",
                    selected && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {selected ? <Check className="size-3" /> : null}
                </span>
                <span className="space-y-0.5">
                  <span className="block text-sm font-medium">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {errors.activityLevel ? <p className="text-sm text-destructive">{errors.activityLevel}</p> : null}
      </fieldset>

      <Field
        label="Vidutiniškai žingsnių per dieną"
        name="avgDailySteps"
        inputMode="numeric"
        placeholder="Neprivaloma, pvz. 7000"
        value={String(values.avgDailySteps ?? "")}
        onChange={(e) => set("avgDailySteps", e.target.value)}
        error={errors.avgDailySteps}
        hint="Jei nežinote, palikite tuščią. Kasdienius žingsnius galėsite įrašyti vėliau."
      />

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">Treniruotės per savaitę</legend>
        <div className="grid grid-cols-8 gap-1.5" role="radiogroup">
          {Array.from({ length: 8 }, (_, n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={workouts === n}
              aria-label={n === 7 ? "7 ar daugiau" : String(n)}
              onClick={() => set("workoutsPerWeek", String(n))}
              className={cn(
                "tabular h-11 rounded-xl bg-muted text-sm font-medium outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                workouts === n && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {n === 7 ? "7+" : n}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Sporto salė, treniruotės, sporto būreliai. Kūno kultūros pamokos skaičiuojamos atskirai.</p>
        {errors.workoutsPerWeek ? <p className="text-sm text-destructive">{errors.workoutsPerWeek}</p> : null}
      </fieldset>
    </div>
  );
}

function GoalFields({ values, set, errors, today }: FieldsProps) {
  const age = useAge(values.dateOfBirth, today);
  const minor = age !== null && age < 18;
  const goals = (values.goals ?? []) as string[];
  // Hidden for minors — unless already selected (e.g. birth date changed), so it can be removed.
  const goalOptions = GOAL_OPTIONS.filter(
    (o) => !(minor && "adultOnly" in o && o.adultOnly && !goals.includes(o.value)),
  );
  return (
    <div className="space-y-6">
      <ChipGroup
        label="Kas jums svarbiausia?"
        hint="Pasirinkite iki 3 tikslų."
        options={goalOptions}
        selected={goals}
        max={3}
        onChange={(v) => set("goals", v as ProfileInput["goals"])}
        error={errors.goals}
      />
      {minor ? <MinorNotice /> : null}
      <ChipGroup
        label="Mitybos pasirinkimai"
        hint="Neprivaloma. Naudojama maisto pasiūlymams."
        options={DIET_OPTIONS}
        selected={(values.dietaryPreferences ?? []) as string[]}
        onChange={(v) => set("dietaryPreferences", v as ProfileInput["dietaryPreferences"])}
        error={errors.dietaryPreferences}
      />
    </div>
  );
}

function AllergyFields({ values, set, errors }: FieldsProps) {
  const selected = (values.allergies ?? []) as string[];
  const known = new Set<string>(ALLERGEN_OPTIONS.map((o) => o.value));
  const custom = selected.filter((a) => !known.has(a));
  const [draft, setDraft] = useState("");
  const inputId = useId();

  const addCustom = () => {
    const v = draft.trim().slice(0, 40);
    if (!v || selected.includes(v) || selected.length >= 15) return;
    set("allergies", [...selected, v]);
    setDraft("");
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Neprivaloma. Jei nurodysite, NUTRIX vengs šių produktų pasiūlymuose. Tai nepakeičia gydytojo patarimo.
      </p>
      <ChipGroup
        label="Alergijos ir netoleravimas"
        options={ALLERGEN_OPTIONS}
        selected={selected.filter((a) => known.has(a))}
        onChange={(v) => set("allergies", [...v, ...custom])}
        error={errors.allergies}
      />
      <div className="space-y-2">
        <Label htmlFor={inputId}>Kita</Label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            value={draft}
            maxLength={40}
            placeholder="pvz. kivi"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCustom();
              }
            }}
          />
          <Button type="button" variant="secondary" size="icon" className="size-11" onClick={addCustom} aria-label="Pridėti">
            <Plus />
          </Button>
        </div>
        {custom.length > 0 ? (
          <ul className="flex flex-wrap gap-2 pt-1">
            {custom.map((c) => (
              <li key={c}>
                <button
                  type="button"
                  onClick={() => set("allergies", selected.filter((a) => a !== c))}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary/15 px-3 text-sm text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  aria-label={`Pašalinti: ${c}`}
                >
                  {c}
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────── generic controls ───────────── */

interface Option {
  value: string;
  label: string;
}

export function ChipGroup({
  label,
  hint,
  options,
  selected,
  onChange,
  max,
  error,
}: {
  label: string;
  hint?: string;
  options: readonly Option[];
  selected: readonly string[];
  onChange: (v: string[]) => void;
  max?: number;
  error?: string;
}) {
  const toggle = (v: string) => {
    if (selected.includes(v)) onChange(selected.filter((s) => s !== v));
    else if (!max || selected.length < max) onChange([...selected, v]);
  };
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{label}</legend>
      {hint ? <p className="-mt-1 text-xs text-muted-foreground">{hint}</p> : null}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.value);
          const disabled = !on && max !== undefined && selected.length >= max;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => toggle(o.value)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-full bg-muted px-4 text-sm outline-none transition-colors",
                "hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-40",
                on && "bg-primary text-primary-foreground hover:bg-primary",
              )}
            >
              {on ? <Check className="size-3.5" aria-hidden /> : null}
              {o.label}
            </button>
          );
        })}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}

function ChoiceGroup({
  label,
  hint,
  options,
  value,
  onChange,
  error,
}: {
  label: string;
  hint?: string;
  options: readonly Option[];
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="grid grid-cols-3 gap-2" role="radiogroup">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-11 rounded-xl bg-muted px-2 py-2 text-sm leading-tight outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
              value === o.value && "bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </fieldset>
  );
}
