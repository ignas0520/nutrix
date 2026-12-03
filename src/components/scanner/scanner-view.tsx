"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Keyboard, Loader2, PackageSearch, RefreshCw, ScanBarcode, Search, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Field } from "@/components/auth/form-parts";
import { ErrorState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { cleanBarcode, type ScannedProduct } from "@/lib/barcode";
import { nutrientsForGrams, type Per100g } from "@/lib/calc/nutrition";
import { PREPARATION_LABELS } from "@/lib/food-search";
import { MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";
import type { FoodItem } from "@/server/dal/nutrition";
import { addFoodToMeal, type LoggedFeedback } from "@/server/actions/nutrition";
import { defaultGrams, parsePackageGrams } from "@/lib/portions";
import { PortionPicker, showLogged } from "@/components/nutrition/portion-picker";
import { lookupBarcode, saveScannedProduct, type LookupResult } from "@/server/actions/scanner";
import { useBarcodeCamera, type CameraState } from "./use-barcode-camera";

const r1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

export function ScannerView({
  today,
  defaultMeal,
  recentScans,
  initialResult = null,
}: {
  today: string;
  defaultMeal: MealType;
  recentScans: FoodItem[];
  /** Dev preview only: start on a given result screen. */
  initialResult?: LookupResult | null;
}) {
  const [result, setResult] = useState<LookupResult | null>(initialResult);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [looking, startLookup] = useTransition();
  // Last item added here: shown as a banner while the camera is ready for the next product.
  const [logged, setLogged] = useState<LoggedFeedback | null>(null);
  // Start the camera without an extra tap: after an add / "scan next", or when permission was granted before.
  const [autoStart, setAutoStart] = useState(false);

  useEffect(() => {
    let cancelled = false;
    navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((p) => {
        if (!cancelled && p.state === "granted") setAutoStart(true);
      })
      .catch(() => {
        /* Permissions API without "camera" (older browsers): keep the tap-to-start button */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const lookup = (code: string) => {
    setLastCode(code);
    setResult(null);
    setLogged(null);
    startLookup(async () => {
      try {
        setResult(await lookupBarcode(code));
      } catch {
        setResult({ status: "error", message: "Nepavyko patikrinti kodo. Patikrinkite ryšį.", barcode: code });
      }
    });
  };

  const camera = useBarcodeCamera(lookup);
  const reset = () => {
    setResult(null);
    setLastCode(null);
  };
  /** Back to the camera, already running, for the next product. */
  const scanNext = (f?: LoggedFeedback) => {
    setLogged(f ?? null);
    setAutoStart(true);
    reset();
  };

  return (
    <div className="mx-auto max-w-lg space-y-5">
      {result === null && !looking ? (
        <>
          {logged ? <LoggedBanner f={logged} /> : null}
          <CameraPanel state={camera.state} videoRef={camera.videoRef} onStart={camera.start} onStop={camera.stop} autoStart={autoStart} />
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const code = cleanBarcode(manual);
              if (code) lookup(code);
            }}
          >
            <div className="flex-1 space-y-2">
              <Label htmlFor="manual-code" className="flex items-center gap-1.5">
                <Keyboard className="size-4 text-muted-foreground" aria-hidden />
                Arba įveskite kodą ranka
              </Label>
              <Input id="manual-code" inputMode="numeric" autoComplete="off" placeholder="pvz. 4770000000000" maxLength={20} value={manual} onChange={(e) => setManual(e.target.value)} />
            </div>
            <Button type="submit" size="icon" className="size-11" aria-label="Ieškoti kodo" disabled={!manual.trim()}>
              <Search />
            </Button>
          </form>
          {recentScans.length > 0 ? (
            <section aria-labelledby="recent-scans" className="space-y-2">
              <h2 id="recent-scans" className="text-sm font-medium text-muted-foreground">
                Neseniai nuskenuoti
              </h2>
              <ul className="divide-y divide-border rounded-3xl bg-card p-2 ring-1 ring-foreground/[0.06]">
                {recentScans.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => setResult({ status: "local", food: f })}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{f.name}</span>
                        <span className="tabular block text-xs text-muted-foreground">
                          {f.brand ? `${f.brand} · ` : ""}
                          {formatNumber(f.per100.kcal)} kcal / 100 g
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : looking ? (
        <div role="status" className="flex flex-col items-center gap-3 rounded-3xl bg-card py-14 ring-1 ring-foreground/[0.06]">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
          <p className="text-sm text-muted-foreground">Ieškoma produkto {lastCode}…</p>
        </div>
      ) : result ? (
        <ResultPanel result={result} today={today} defaultMeal={defaultMeal} onRescan={() => scanNext()} onAdded={scanNext} onRetry={() => lastCode && lookup(lastCode)} />
      ) : null}
    </div>
  );
}

/* ───────────── camera ───────────── */

const CAMERA_MESSAGES: Partial<Record<CameraState["kind"], { title: string; body: string }>> = {
  denied: {
    title: "Prieiga prie kameros neleista",
    body: "Leiskite naudoti kamerą naršyklės nustatymuose (iPhone: Nustatymai → Safari → Kamera) ir bandykite dar kartą. Kodą galite įvesti ir ranka.",
  },
  no_camera: { title: "Kamera nerasta", body: "Šiame įrenginyje kameros nėra. Įveskite kodą ranka." },
  busy: { title: "Kamera užimta", body: "Uždarykite kitas programas, naudojančias kamerą, ir bandykite dar kartą." },
  insecure: {
    title: "Kamerai reikia saugaus ryšio (HTTPS)",
    body: "Naršyklės leidžia kamerą tik per HTTPS arba localhost. Atidarykite NUTRIX saugiu adresu arba įveskite kodą ranka.",
  },
  unsupported: { title: "Naršyklė nepalaiko kameros", body: "Atnaujinkite naršyklę arba įveskite kodą ranka." },
};

function CameraPanel({
  state,
  videoRef,
  onStart,
  onStop,
  autoStart,
}: {
  state: CameraState;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onStart: () => void;
  onStop: () => void;
  autoStart: boolean;
}) {
  const active = state.kind === "scanning" || state.kind === "starting";
  const idle = state.kind === "idle";
  // Runs once the <video> is mounted (the camera needs it). Deferred so it is not a setState inside the effect body.
  useEffect(() => {
    if (!autoStart || !idle) return;
    const t = setTimeout(onStart, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once per mount / when auto-start turns on
  }, [autoStart]);
  const msg = state.kind === "error" ? { title: "Kameros klaida", body: state.message } : CAMERA_MESSAGES[state.kind];
  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-card ring-1 ring-foreground/[0.06]">
        <video ref={videoRef} className={cn("absolute inset-0 size-full object-cover", !active && "invisible")} playsInline muted aria-label="Kameros vaizdas" />
        {active ? (
          <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="relative h-1/3 w-4/5 rounded-2xl border-2 border-primary/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]">
              <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-primary/80" />
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
            {msg ? (
              <>
                <CameraOff className="size-8 text-muted-foreground" aria-hidden />
                <p className="font-medium">{msg.title}</p>
                <p className="max-w-sm text-sm text-muted-foreground">{msg.body}</p>
              </>
            ) : (
              <>
                <div className="grid size-14 place-items-center rounded-2xl bg-primary/15 text-primary">
                  <ScanBarcode className="size-7" aria-hidden />
                </div>
                <p className="max-w-xs text-sm text-muted-foreground">Nukreipkite kamerą į produkto brūkšninį kodą.</p>
              </>
            )}
          </div>
        )}
        {state.kind === "starting" ? (
          <div className="absolute inset-0 grid place-items-center bg-background/50">
            <Loader2 className="size-6 animate-spin text-primary" aria-label="Įjungiama kamera" />
          </div>
        ) : null}
      </div>
      {active ? (
        <Button variant="secondary" size="lg" className="w-full" onClick={onStop}>
          Sustabdyti kamerą
        </Button>
      ) : (
        <Button size="lg" className="w-full" onClick={onStart}>
          <Camera />
          {msg ? "Bandyti dar kartą" : "Įjungti kamerą"}
        </Button>
      )}
      {state.kind === "scanning" ? (
        <p className="text-center text-xs text-muted-foreground" aria-live="polite">
          Skenuojama… Laikykite kodą rėmelyje, gerai apšviestą.
        </p>
      ) : null}
    </div>
  );
}

/* ───────────── results ───────────── */

function ResultPanel({
  result,
  today,
  defaultMeal,
  onRescan,
  onAdded,
  onRetry,
}: {
  result: LookupResult;
  today: string;
  defaultMeal: MealType;
  onRescan: () => void;
  onAdded: (f?: LoggedFeedback) => void;
  onRetry: () => void;
}) {
  const rescan = (
    <Button variant="secondary" size="lg" className="w-full" onClick={onRescan}>
      <ScanBarcode />
      Skenuoti kitą
    </Button>
  );
  switch (result.status) {
    case "local":
      return (
        <div className="space-y-4">
          <KnownFood food={result.food} today={today} defaultMeal={defaultMeal} onDone={onAdded} />
          {rescan}
        </div>
      );
    case "found":
      return (
        <div className="space-y-4">
          <ConfirmProduct product={result.product} today={today} defaultMeal={defaultMeal} onDone={onAdded} />
          {rescan}
        </div>
      );
    case "not_found":
      return (
        <div className="space-y-4">
          <div className="space-y-3 rounded-3xl bg-card p-6 text-center ring-1 ring-foreground/[0.06]">
            <PackageSearch className="mx-auto size-8 text-muted-foreground" aria-hidden />
            <p className="font-medium">Produktas nerastas</p>
            <p className="text-sm text-muted-foreground">
              Kodo <span className="tabular text-foreground">{result.barcode}</span> nėra nei jūsų produktuose, nei Open Food Facts duomenų bazėje.
            </p>
            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
              <Link
                href={`/nutrition/foods/new?barcode=${result.barcode}&return=${encodeURIComponent("/scanner")}`}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Sukurti produktą pagal etiketę
              </Link>
              <Link
                href="/nutrition/add"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-muted px-4 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Ieškoti pagal pavadinimą
              </Link>
            </div>
          </div>
          {rescan}
        </div>
      );
    case "invalid":
      return (
        <div className="space-y-4">
          <ErrorState title="Kodas neteisingas" body={result.message} />
          {rescan}
        </div>
      );
    case "error":
      return (
        <div className="space-y-4">
          <div role="alert" className="flex items-start gap-3 rounded-2xl bg-destructive/10 p-4 text-sm">
            <WifiOff className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <div className="space-y-1">
              <p className="font-medium text-destructive">{result.message}</p>
              <p className="text-muted-foreground">Kodas: {result.barcode}</p>
            </div>
          </div>
          <Button size="lg" className="w-full" onClick={onRetry}>
            <RefreshCw />
            Bandyti dar kartą
          </Button>
          {rescan}
        </div>
      );
  }
}

function MealPicker({ value, onChange }: { value: MealType; onChange: (m: MealType) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Valgymas</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {MEAL_TYPES.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={value === m}
            onClick={() => onChange(m)}
            className={cn(
              "h-10 rounded-xl bg-muted text-xs font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
              value === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
            )}
          >
            {MEAL_LABELS[m]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Preview({ per100, grams }: { per100: Per100g | null; grams: string }) {
  const g = Number(grams.replace(",", "."));
  const p = per100 && Number.isFinite(g) && g > 0 ? nutrientsForGrams(per100, g) : null;
  return (
    <dl className="tabular grid grid-cols-4 gap-2 rounded-2xl bg-muted p-3 text-center" aria-live="polite">
      {[
        ["kcal", p ? formatNumber(Math.round(p.kcal)) : "—"],
        ["Baltymai", p ? `${r1(p.protein)} g` : "—"],
        ["Angliav.", p ? `${r1(p.carbs)} g` : "—"],
        ["Riebalai", p ? `${r1(p.fat)} g` : "—"],
      ].map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] text-muted-foreground">{k}</dt>
          <dd className="text-sm font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function OffAttribution() {
  return (
    <p className="text-xs text-muted-foreground">
      Duomenys:{" "}
      <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">
        Open Food Facts
      </a>{" "}
      (ODbL). Bendruomenės pildoma duomenų bazė – patikrinkite pagal etiketę.
    </p>
  );
}

/** Product already in the user's foods or the shared catalogue. */
function KnownFood({ food, today, defaultMeal, onDone }: { food: FoodItem; today: string; defaultMeal: MealType; onDone: (f?: LoggedFeedback) => void }) {
  const [meal, setMeal] = useState(defaultMeal);
  const [grams, setGrams] = useState(() => defaultGrams(food.lastGrams));
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          let res: Awaited<ReturnType<typeof addFoodToMeal>>;
          try {
            res = await addFoodToMeal({ date: today, mealType: meal, foodId: food.id, grams });
          } catch {
            return void toast.error("Nėra ryšio. Bandykite dar kartą.");
          }
          if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
          showLogged(res.data, res.message);
          onDone(res.data);
        });
      }}
    >
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">{food.isOwn ? "Jūsų produktas" : "Rasta"}</p>
        <h2 className="text-lg font-semibold">{food.name}</h2>
        <p className="tabular text-sm text-muted-foreground">
          {[food.brand, PREPARATION_LABELS[food.preparation]].filter(Boolean).join(" · ")}
          {food.brand || food.preparation !== "na" ? " · " : ""}
          100 g: {formatNumber(food.per100.kcal)} kcal · B {r1(food.per100.protein)} · A {r1(food.per100.carbs)} · R {r1(food.per100.fat)}
        </p>
        {food.isOwn ? (
          <Link href={`/nutrition/foods/${food.id}`} className="text-sm text-primary underline-offset-4 hover:underline">
            Taisyti duomenis
          </Link>
        ) : null}
      </div>
      <MealPicker value={meal} onChange={setMeal} />
      <Field label="Kiekis (g)" name="grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} />
      <PortionPicker grams={grams} onChange={setGrams} lastGrams={food.lastGrams} />
      <Preview per100={food.per100} grams={grams} />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Pridėti į: {MEAL_LABELS[meal]}
      </Button>
    </form>
  );
}

const MISSING_LABELS = { kcal: "energija", protein: "baltymai", carbs: "angliavandeniai", fat: "riebalai", name: "pavadinimas" } as const;
const s = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

/** Product from Open Food Facts: user reviews/corrects values, then saves (and optionally adds). */
function ConfirmProduct({ product, today, defaultMeal, onDone }: { product: ScannedProduct; today: string; defaultMeal: MealType; onDone: (f?: LoggedFeedback) => void }) {
  const router = useRouter();
  const [v, setV] = useState({
    name: product.name,
    brand: product.brand ?? "",
    kcal: s(product.per100.kcal),
    protein: s(product.per100.protein),
    carbs: s(product.per100.carbs),
    fat: s(product.per100.fat),
    fiber: s(product.per100.fiber),
  });
  const [meal, setMeal] = useState(defaultMeal);
  const [grams, setGrams] = useState("100");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v, val: string) => {
    setV((x) => ({ ...x, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const num = (x: string) => {
    const n = Number(x.replace(",", "."));
    return x.trim() !== "" && Number.isFinite(n) ? n : null;
  };
  const per100: Per100g | null =
    num(v.kcal) !== null && num(v.protein) !== null && num(v.carbs) !== null && num(v.fat) !== null
      ? { kcal: num(v.kcal)!, protein: num(v.protein)!, carbs: num(v.carbs)!, fat: num(v.fat)!, fiber: num(v.fiber) }
      : null;

  const submit = (addToDiary: boolean) =>
    start(async () => {
      const res = await saveScannedProduct({
        food: { ...v, barcode: product.barcode, preparation: "na" },
        add: addToDiary ? { date: today, mealType: meal, grams } : undefined,
      });
      if (res.status === "error") {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.message ?? "Nepavyko.");
        return;
      }
      if (addToDiary) showLogged(res.data?.logged, res.message);
      else toast.success(res.message ?? "Išsaugota.");
      router.refresh();
      onDone(addToDiary ? res.data?.logged : undefined);
    });

  const field = (k: keyof typeof v, label: string, opts: { decimal?: boolean; placeholder?: string } = {}) => (
    <Field
      label={label}
      name={k}
      inputMode={opts.decimal ? "decimal" : undefined}
      placeholder={opts.placeholder}
      value={v[k]}
      onChange={(e) => set(k, e.target.value)}
      error={errors[k]}
      className={cn((product.missing as readonly string[]).includes(k) && !v[k] && "[&_input]:border-warning")}
    />
  );

  return (
    <form
      noValidate
      className="space-y-5 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06] sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
      }}
    >
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Rasta Open Food Facts</p>
        <h2 className="text-lg font-semibold">{product.name || "Be pavadinimo"}</h2>
        <p className="tabular text-sm text-muted-foreground">
          {[product.brand, product.quantity, product.barcode].filter(Boolean).join(" · ")}
        </p>
      </div>

      {product.missing.length > 0 ? (
        <div role="alert" className="flex gap-3 rounded-2xl bg-warning/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p>
            Trūksta duomenų: {product.missing.map((m) => MISSING_LABELS[m]).join(", ")}. Įveskite juos iš etiketės (100 g).
          </p>
        </div>
      ) : null}
      {product.warnings.map((w) => (
        <div key={w} role="alert" className="flex gap-3 rounded-2xl bg-warning/10 p-4 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p>{w}</p>
        </div>
      ))}

      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Patikrinkite ir, jei reikia, pataisykite. Išsaugosite savo kopiją – ją galėsite taisyti vėliau.</p>
        {field("name", "Pavadinimas")}
        {field("brand", "Gamintojas", { placeholder: "Neprivaloma" })}
        <p className="pt-1 text-sm font-medium">Maistinė vertė 100 g</p>
        {field("kcal", "Energija (kcal)", { decimal: true })}
        <div className="grid grid-cols-2 gap-4">
          {field("protein", "Baltymai (g)", { decimal: true })}
          {field("carbs", "Angliavandeniai (g)", { decimal: true })}
          {field("fat", "Riebalai (g)", { decimal: true })}
          {field("fiber", "Skaidulos (g)", { decimal: true, placeholder: "Nežinoma" })}
        </div>
      </div>

      <div className="space-y-4 border-t border-border pt-5">
        <MealPicker value={meal} onChange={setMeal} />
        <Field label="Kiekis (g)" name="grams" inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} />
        <PortionPicker grams={grams} onChange={setGrams} packageGrams={parsePackageGrams(product.quantity)} />
        <Preview per100={per100} grams={grams} />
      </div>

      <div className="space-y-2">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Pridėti į: {MEAL_LABELS[meal]}
        </Button>
        <Button type="button" variant="ghost" className="w-full" disabled={pending} onClick={() => submit(false)}>
          Tik išsaugoti produktą
        </Button>
      </div>
      <OffAttribution />
    </form>
  );
}

/** Shown above the camera after adding: confirms the last item and the day so far. */
function LoggedBanner({ f }: { f: LoggedFeedback }) {
  return (
    <div role="status" className="flex items-center gap-3 rounded-2xl bg-primary/12 p-3 text-sm ring-1 ring-primary/30">
      <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="block truncate font-medium">Pridėta: {f.name}</span>
        <span className="tabular text-xs text-muted-foreground">
          +{formatNumber(f.addedKcal)} kcal · šiandien {formatNumber(f.dayKcal)} kcal · skenuokite kitą
        </span>
      </p>
      <Link href="/nutrition" className="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline">
        Dienoraštis
      </Link>
    </div>
  );
}
