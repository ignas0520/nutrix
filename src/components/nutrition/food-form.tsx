"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/auth/form-parts";
import { ErrorState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { foodSchema, foodWarnings, type FoodInput } from "@/lib/validation/nutrition";
import { deleteFood, saveFood } from "@/server/actions/nutrition";
import { confirmDialog } from "@/components/common/confirm-dialog";

const PREP_OPTIONS = [
  { value: "na", label: "Netaikoma", hint: "Pvz. jogurtas, duona, gėrimas" },
  { value: "raw", label: "Prieš gaminant", hint: "Sausi ryžiai, žalia mėsa" },
  { value: "cooked", label: "Po gaminimo", hint: "Virti ryžiai, kepta mėsa" },
] as const;

type Values = { name: string; brand: string; barcode: string; preparation: "raw" | "cooked" | "na"; kcal: string; protein: string; carbs: string; fat: string; fiber: string };

export function FoodForm({
  foodId,
  initial,
  returnTo,
}: {
  foodId?: string;
  initial?: Partial<Values>;
  returnTo: string;
}) {
  const router = useRouter();
  const [v, setV] = useState<Values>({
    name: "",
    brand: "",
    barcode: "",
    preparation: "na",
    kcal: "",
    protein: "",
    carbs: "",
    fat: "",
    fiber: "",
    ...initial,
  });
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = (k: keyof Values, val: string) => {
    setV((s) => ({ ...s, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setConfirmed(false);
  };

  const submit = () => {
    const parsed = foodSchema.safeParse(v as FoodInput);
    if (!parsed.success) {
      const e: Record<string, string> = {};
      for (const i of parsed.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      return;
    }
    const w = foodWarnings(parsed.data);
    if (w.length && !confirmed) {
      setWarnings(w);
      setConfirmed(true); // next submit saves
      return;
    }
    setFormError(null);
    start(async () => {
      const res = await saveFood(v, foodId);
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        setFormError(res.message ?? "Nepavyko išsaugoti.");
        return;
      }
      toast.success(res.message ?? "Išsaugota.");
      router.push(returnTo);
    });
  };

  const num = (k: keyof Values, label: string, placeholder: string) => (
    <Field label={label} name={k} inputMode="decimal" placeholder={placeholder} value={v[k]} onChange={(e) => set(k, e.target.value)} error={errors[k]} />
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="space-y-5"
    >
      {formError ? <ErrorState title={formError} /> : null}
      <div className="space-y-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <Field label="Pavadinimas" name="name" value={v.name} maxLength={200} onChange={(e) => set("name", e.target.value)} error={errors.name} />
        <Field label="Gamintojas" name="brand" placeholder="Neprivaloma" value={v.brand} maxLength={120} onChange={(e) => set("brand", e.target.value)} error={errors.brand} />
        <Field
          label="Brūkšninis kodas"
          name="barcode"
          inputMode="numeric"
          placeholder="Neprivaloma"
          maxLength={20}
          value={v.barcode}
          onChange={(e) => set("barcode", e.target.value)}
          error={errors.barcode}
          hint="Kitą kartą nuskenavus šį kodą, produktas bus rastas iškart."
        />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Būklė</legend>
          <p className="text-xs text-muted-foreground">
            Žalių ir pagamintų produktų vertės skiriasi (pvz. 100 g sausų ryžių ≈ 360 kcal, virtų ≈ 130 kcal).
          </p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
            {PREP_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={v.preparation === o.value}
                onClick={() => set("preparation", o.value)}
                className={cn(
                  "rounded-xl bg-muted px-3 py-2.5 text-left outline-none ring-1 ring-transparent transition-colors hover:bg-accent focus-visible:ring-ring",
                  v.preparation === o.value && "bg-primary/10 ring-primary/60",
                )}
              >
                <span className="block text-sm font-medium">{o.label}</span>
                <span className="block text-xs text-muted-foreground">{o.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <div className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6">
        <div>
          <h2 className="text-base font-semibold">Maistinė vertė 100 g</h2>
          <p className="text-xs text-muted-foreground">Perrašykite iš etiketės.</p>
        </div>
        {num("kcal", "Energija (kcal)", "pvz. 250")}
        <div className="grid grid-cols-2 gap-4">
          {num("protein", "Baltymai (g)", "0")}
          {num("carbs", "Angliavandeniai (g)", "0")}
          {num("fat", "Riebalai (g)", "0")}
          {num("fiber", "Skaidulos (g)", "Neprivaloma")}
        </div>
      </div>

      {warnings.length && confirmed ? (
        <div role="alert" className="flex gap-3 rounded-2xl bg-warning/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <div className="space-y-1">
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
            <p className="text-muted-foreground">Jei duomenys teisingi, spauskite „Išsaugoti vis tiek“.</p>
          </div>
        </div>
      ) : null}

      <div className="flex gap-2">
        {foodId ? (
          <Button
            type="button"
            variant="destructive"
            size="lg"
            disabled={pending}
            aria-label="Ištrinti produktą"
            onClick={async () => {
              if (!(await confirmDialog({ title: "Ištrinti produktą?", body: "Jau įrašyti dienoraščio įrašai liks.", confirmLabel: "Ištrinti", destructive: true }))) return;
              start(async () => {
                const res = await deleteFood(foodId);
                if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                toast.success(res.message ?? "Ištrinta.");
                router.push("/nutrition/foods");
              });
            }}
          >
            <Trash2 />
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="flex-1" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {warnings.length && confirmed ? "Išsaugoti vis tiek" : foodId ? "Išsaugoti pakeitimus" : "Sukurti produktą"}
        </Button>
      </div>
    </form>
  );
}
