"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, ImageIcon, Loader2, PencilLine, RotateCcw, ScanSearch, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataBadge, EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { nutrientsForGrams, type Per100g } from "@/lib/calc/nutrition";
import { CONFIDENCE_LABEL, CONFIDENCE_VALUE, FOOD_HINT_MAX, GRAMS_SOURCE_LABEL, MAX_IMAGE_BASE64_CHARS, PHOTO_MAX_EDGE_PX, type Confidence, type GramsSource } from "@/lib/food-photo";
import { MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/validation/nutrition";
import { prepareImage } from "@/components/progress/photo-upload";
import { analyzeFoodPhoto, saveFoodPhotoItems, type AnalyzeResult, type AnalyzedItem, type PhotoMatch } from "@/server/actions/food-photo";

const r0 = (n: number) => formatNumber(n, { maximumFractionDigits: 0 });
/** Tap-to-add starters for the description (the user completes the numbers). */
const HINT_CHIPS = ["apie ___ g", "riebumas ___ %", "be aliejaus", "kepta aliejuje", "virta", "su padažu", "su sūriu"];

interface Row {
  key: string;
  include: boolean;
  name: string;
  grams: string;
  /** "ai" or a catalogue food id. */
  choice: string;
  ai: Per100g;
  matches: PhotoMatch[];
  confidence: Confidence;
  gramsSource: GramsSource;
  note: string;
}

const toRows = (items: AnalyzedItem[]): Row[] =>
  items.map((i, n) => ({
    key: `${n}-${i.name}`,
    include: true,
    name: i.name,
    grams: String(i.grams).replace(".", ","),
    gramsSource: i.gramsSource,
    choice: "ai",
    ai: i.per100,
    matches: i.matches,
    confidence: i.confidence,
    note: i.note,
  }));

const parseGrams = (s: string) => {
  const n = Number(s.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) && n > 0 && n <= 2000 ? n : null;
};
const per100Of = (r: Row) => (r.choice === "ai" ? r.ai : (r.matches.find((m) => m.id === r.choice)?.per100 ?? r.ai));

async function fileToDataUrl(file: File): Promise<string> {
  // Downscale + strip metadata (GPS etc.) in the browser; only this copy is sent.
  let quality = 0.8;
  for (;;) {
    const blob = await prepareImage(file, { maxSide: PHOTO_MAX_EDGE_PX, quality });
    const url = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error("Nepavyko nuskaityti nuotraukos."));
      fr.readAsDataURL(blob);
    });
    if (url.length - 23 <= MAX_IMAGE_BASE64_CHARS || quality <= 0.45) return url;
    quality -= 0.15;
  }
}

export function FoodPhoto({
  date,
  initialMeal,
  aiConfigured,
  preview,
}: {
  date: string;
  initialMeal: MealType;
  aiConfigured: boolean;
  /** Dev preview only: start on the review step with this result. */
  preview?: Extract<AnalyzeResult, { status: "success" }>;
}) {
  const router = useRouter();
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [image, setImage] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const hintRef = useRef<HTMLTextAreaElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [result, setResult] = useState<Extract<AnalyzeResult, { status: "success" }> | null>(preview ?? null);
  const [rows, setRows] = useState<Row[]>(() => (preview ? toRows(preview.items) : []));
  const [analyzing, startAnalyze] = useTransition();
  const [saving, startSave] = useTransition();

  const back = `/nutrition/add?date=${date}&meal=${meal}`;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    try {
      setImage(await fileToDataUrl(file));
      setResult(null);
      setRows([]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nepavyko apdoroti nuotraukos.");
    } finally {
      setPreparing(false);
      if (camRef.current) camRef.current.value = "";
      if (galRef.current) galRef.current.value = "";
    }
  };

  const analyze = () =>
    startAnalyze(async () => {
      // Drop chip parts whose blank ("___") was never filled in.
      const clean = hint
        .split(",")
        .filter((p) => !p.includes("___"))
        .join(",")
        .trim();
      if (!image && clean.length < 2) return;
      let res: AnalyzeResult;
      try {
        res = await analyzeFoodPhoto({ image: image ?? undefined, hint: clean || undefined });
      } catch {
        toast.error("Nėra ryšio. Nuotraukų atpažinimas veikia tik prisijungus.");
        return;
      }
      if (res.status === "error") {
        toast.error(res.message);
        return;
      }
      setResult(res);
      setRows(toRows(res.items));
    });

  const reset = () => {
    setImage(null);
    setResult(null);
    setRows([]);
  };
  /** Back to the input step with the same photo, to add a description and try again. */
  const retryWithHint = () => {
    setResult(null);
    setRows([]);
  };

  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const chosen = rows.filter((r) => r.include);
  const invalid = chosen.some((r) => parseGrams(r.grams) === null || (r.choice === "ai" && !r.name.trim()));
  const totals = chosen.reduce(
    (t, r) => {
      const g = parseGrams(r.grams);
      if (g === null) return t;
      const n = nutrientsForGrams(per100Of(r), g);
      return { kcal: t.kcal + n.kcal, protein: t.protein + n.protein };
    },
    { kcal: 0, protein: 0 },
  );

  const save = () =>
    startSave(async () => {
      const items = chosen.map((r) => ({
        name: r.name.trim(),
        grams: parseGrams(r.grams) ?? 0,
        confidence: CONFIDENCE_VALUE[r.confidence],
        foodId: r.choice === "ai" ? null : r.choice,
        per100: r.ai,
      }));
      let res;
      try {
        res = await saveFoodPhotoItems({ date, mealType: meal, items });
      } catch {
        toast.error("Nėra ryšio. Bandykite dar kartą.");
        return;
      }
      if (res.status === "error") {
        toast.error(res.message);
        return;
      }
      toast.success(res.message);
      router.push(`/nutrition?date=${date}`);
    });

  const header = (
    <div className="flex items-center gap-2">
      <Link
        href={back}
        className="grid size-11 shrink-0 place-items-center rounded-xl bg-card ring-1 ring-foreground/[0.06] outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label="Grįžti"
      >
        <ArrowLeft className="size-5" aria-hidden />
      </Link>
      <div className="min-w-0">
        <p className="font-semibold">Maistas iš nuotraukos</p>
        <p className="tabular text-xs text-muted-foreground">{date}</p>
      </div>
    </div>
  );

  if (!aiConfigured) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        {header}
        <EmptyState
          icon={Camera}
          title="AI nesukonfigūruotas"
          body="Nuotraukų atpažinimui serveryje reikia AI rakto. Kol kas maistą pridėkite paieška arba brūkšninio kodo skeneriu."
          action={
            <Button variant="secondary" asChild>
              <Link href={back}>Pridėti kitu būdu</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 pb-28">
      {header}

      {/* Hidden inputs: camera (rear) and gallery */}
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      <input ref={galRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void onFile(e.target.files?.[0])} />

      {!result ? (
        <section className="space-y-4 rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
          {image ? (
            <div className="relative overflow-hidden rounded-2xl bg-surface">
              {/* eslint-disable-next-line @next/next/no-img-element -- local data URL preview */}
              <img src={image} alt="Pasirinkta maisto nuotrauka" className={cn("max-h-[55vh] w-full object-contain", analyzing && "opacity-40")} />
              {analyzing ? (
                <div className="absolute inset-0 grid place-items-center">
                  <div className="flex flex-col items-center gap-2 rounded-2xl bg-background/80 px-5 py-4 text-sm backdrop-blur">
                    <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
                    <span role="status">Atpažįstama… gali užtrukti iki 30 s</span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-primary/15 text-primary">
                <Camera className="size-6" aria-hidden />
              </span>
              <div className="space-y-1">
                <p className="font-medium">Nufotografuokite lėkštę</p>
                <p className="text-sm text-muted-foreground">AI pasiūlys produktus ir apytikslius kiekius. Prieš įrašant viską galėsite pataisyti.</p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="food-hint" className="flex items-center gap-1.5 text-sm font-medium">
              <PencilLine className="size-4 text-primary" aria-hidden />
              {image ? "Aprašykite, kas nuotraukoje" : "Ką valgote?"} <span className="font-normal text-muted-foreground">(neprivaloma)</span>
            </label>
            <textarea
              ref={hintRef}
              id="food-hint"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              maxLength={FOOD_HINT_MAX}
              rows={2}
              placeholder="pvz. makaronai su faršu, faršas ne riebesnis nei 20 %, apie 350 g"
              disabled={analyzing}
              className="w-full resize-none rounded-xl border border-input bg-transparent px-3 py-2.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 sm:text-sm"
            />
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" role="group" aria-label="Greitai pridėti">
              {HINT_CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={analyzing}
                  onClick={() => {
                    const next = (hint.trim() ? `${hint.trim().replace(/[,;]$/, "")}, ${c}` : c).slice(0, FOOD_HINT_MAX);
                    setHint(next);
                    // Put the cursor on the blank so the user only types the number.
                    requestAnimationFrame(() => {
                      const el = hintRef.current;
                      if (!el) return;
                      el.focus();
                      const at = next.lastIndexOf("___");
                      if (at >= 0) el.setSelectionRange(at, at + 3);
                      else el.setSelectionRange(next.length, next.length);
                    });
                  }}
                  className="h-8 shrink-0 rounded-full bg-muted px-3 text-xs text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  + {c}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">AI naudos jūsų aprašymą: kiekį, riebumą, ingredientus, gaminimo būdą. Galima ir be nuotraukos.</p>
          </div>

          {!image && hint.trim().length >= 2 && !analyzing ? (
            <Button size="lg" className="w-full" onClick={analyze}>
              <ScanSearch />
              Įvertinti pagal aprašymą
            </Button>
          ) : null}
          {!image && analyzing ? (
            <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden />
              Vertinama…
            </p>
          ) : null}

          {image && !analyzing ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" onClick={analyze}>
                <ScanSearch />
                Atpažinti
              </Button>
              <Button size="lg" variant="secondary" onClick={() => camRef.current?.click()} disabled={preparing}>
                <RotateCcw />
                Kita nuotrauka
              </Button>
            </div>
          ) : !image ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" onClick={() => camRef.current?.click()} disabled={preparing}>
                {preparing ? <Loader2 className="animate-spin" /> : <Camera />}
                Fotografuoti
              </Button>
              <Button size="lg" variant="secondary" onClick={() => galRef.current?.click()} disabled={preparing}>
                <ImageIcon />
                Iš galerijos
              </Button>
            </div>
          ) : null}

          <ul className="space-y-1 text-xs text-muted-foreground">
            <li>• Fotografuokite iš viršaus, gerame apšvietime, kad matytųsi visa lėkštė.</li>
            <li>• Šalia esanti šakutė ar ranka padeda įvertinti porcijos dydį.</li>
            <li>• Supakuotam produktui nufotografuokite pakuotę taip, kad matytųsi svoris (pvz. „10,3 g“).</li>
            <li>• Nuotrauka siunčiama AI tik atpažinimui ir nėra saugoma.</li>
          </ul>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-card p-1.5 ring-1 ring-foreground/[0.06]" role="radiogroup" aria-label="Valgymas">
            {MEAL_TYPES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={meal === m}
                onClick={() => setMeal(m)}
                className={cn(
                  "h-10 rounded-xl text-xs font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
                  meal === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                {MEAL_LABELS[m]}
              </button>
            ))}
          </div>

          <div className="flex items-start gap-3 rounded-2xl bg-card p-3 text-sm ring-1 ring-foreground/[0.06]">
            <PencilLine className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <p className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">Jūsų aprašymas</span>
              <span className={cn(!hint.trim() && "text-muted-foreground")}>{hint.trim() || "Nepridėtas"}</span>
            </p>
            <Button size="sm" variant="secondary" onClick={retryWithHint}>
              {hint.trim() ? "Pataisyti" : "Pridėti"}
            </Button>
          </div>

          <div className="flex items-start gap-3 rounded-2xl bg-warning/10 p-4 text-sm ring-1 ring-warning/25">
            <DataBadge status="estimate" className="mt-0.5 shrink-0" />
            <p className="text-muted-foreground">
              Kiekiai iš nuotraukos apytiksliai. Paslėpto aliejaus, padažų ar gėrimų AI gali nematyti – patikrinkite ir pataisykite prieš įrašydami.
              {result.note ? <span className="mt-1 block text-foreground">{result.note}</span> : null}
            </p>
          </div>

          {!result.isFood ? (
            <EmptyState
              icon={ScanSearch}
              title="Maisto neatpažinta"
              body="Aprašykite trumpai, ką valgėte (pvz. „makaronai su faršu, ~300 g“), ir bandykite dar kartą – arba nufotografuokite iš arčiau ir šviesiau."
              action={
                <Button onClick={retryWithHint}>
                  <PencilLine />
                  Pridėti aprašymą
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <ItemCard key={r.key} r={r} onChange={(p) => update(r.key, p)} />
              ))}
            </ul>
          )}

          <Button variant="ghost" className="w-full text-muted-foreground" onClick={reset}>
            <RotateCcw />
            Kita nuotrauka
          </Button>

          {result.isFood ? (
            <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))] z-20 border-t border-border bg-background/90 px-4 py-3 backdrop-blur-xl md:bottom-0 md:left-64">
              <div className="mx-auto flex max-w-2xl items-center gap-3">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="tabular font-semibold">≈ {r0(totals.kcal)} kcal</p>
                  <p className="tabular truncate text-xs text-muted-foreground">
                    {chosen.length} prod. · baltymų ≈ {r0(totals.protein)} g
                  </p>
                </div>
                <Button size="lg" disabled={saving || chosen.length === 0 || invalid} onClick={save}>
                  {saving ? <Loader2 className="animate-spin" /> : null}
                  Įrašyti
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function ItemCard({ r, onChange }: { r: Row; onChange: (p: Partial<Row>) => void }) {
  const g = parseGrams(r.grams);
  const per100 = per100Of(r);
  const n = g === null ? null : nutrientsForGrams(per100, g);
  const match = r.matches.find((m) => m.id === r.choice);
  return (
    <li className={cn("space-y-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/[0.06]", !r.include && "opacity-55")}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={r.include}
          onChange={(e) => onChange({ include: e.target.checked })}
          className="mt-3 size-5 shrink-0 accent-[var(--primary)]"
          aria-label={`Įtraukti: ${r.name}`}
        />
        <div className="min-w-0 flex-1 space-y-2">
          {match ? (
            <p className="pt-2 font-medium">{match.label}</p>
          ) : (
            <Input value={r.name} onChange={(e) => onChange({ name: e.target.value })} aria-label="Pavadinimas" maxLength={120} />
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                "rounded-full px-2 py-0.5 font-medium",
                r.confidence === "high" ? "bg-primary/15 text-primary" : r.confidence === "medium" ? "bg-muted text-muted-foreground" : "bg-warning/15 text-warning",
              )}
            >
              {CONFIDENCE_LABEL[r.confidence]}
            </span>
            <span className={cn("rounded-full px-2 py-0.5", r.gramsSource === "estimate" ? "bg-warning/15 text-warning" : "bg-primary/15 text-primary")}>
              {GRAMS_SOURCE_LABEL[r.gramsSource]}
            </span>
            {r.note ? <span className="text-muted-foreground">{r.note}</span> : null}
          </div>
        </div>
        <Button size="icon" variant="ghost" className="size-10 shrink-0 text-muted-foreground" onClick={() => onChange({ include: false })} aria-label={`Neįtraukti: ${r.name}`}>
          <Trash2 className="size-4" />
        </Button>
      </div>

      <div className="grid grid-cols-[6.5rem_1fr] gap-2 pl-8">
        <label className="space-y-1">
          <span className="text-xs text-muted-foreground">Kiekis, g</span>
          <Input
            inputMode="decimal"
            value={r.grams}
            onChange={(e) => onChange({ grams: e.target.value })}
            aria-invalid={g === null ? true : undefined}
            className="tabular"
          />
        </label>
        <label className="min-w-0 space-y-1">
          <span className="text-xs text-muted-foreground">Maistinės vertės</span>
          <select
            value={r.choice}
            onChange={(e) => onChange({ choice: e.target.value })}
            className="h-11 w-full min-w-0 truncate rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="ai">AI įvertis · {r0(r.ai.kcal)} kcal/100 g</option>
            {r.matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {r0(m.per100.kcal)} kcal/100 g
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="tabular pl-8 text-sm text-muted-foreground">
        {n === null ? (
          <span className="text-destructive">Įveskite kiekį nuo 1 iki 2000 g.</span>
        ) : (
          <>
            <span className="font-medium text-foreground">≈ {r0(n.kcal)} kcal</span> · B {r0(n.protein)} g · A {r0(n.carbs)} g · R {r0(n.fat)} g
          </>
        )}
      </p>
    </li>
  );
}
