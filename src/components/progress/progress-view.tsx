"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Columns2, ImageIcon, Info, Plus, Ruler, Scale, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/common/states";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { measurementSummaries, RANGES, trendChange, weeklyAverages, weightSeries, type BodyEntry, type RangeId } from "@/lib/body-progress";
import type { BodyProgressData } from "@/server/dal/body";
import { EntryDialog } from "./entry-form";
import { MetricChart, WeightChart } from "./progress-charts";

const n1 = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });
const signed = (n: number, unit: string) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${n1(Math.abs(n))} ${unit}`;
const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("lt-LT", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

export function ProgressView({ data, today }: { data: BodyProgressData; today: string }) {
  const [range, setRange] = useState<RangeId>("30");
  const [editing, setEditing] = useState<BodyEntry | null | "new">(null);
  const [metric, setMetric] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const series = useMemo(() => weightSeries(data.entries, range, today), [data.entries, range, today]);
  const change = trendChange(series);
  const weeks = useMemo(() => weeklyAverages(data.entries), [data.entries]);
  const measurements = useMemo(() => measurementSummaries(data.entries, range, today), [data.entries, range, today]);
  const selected = measurements.find((m) => m.key === metric) ?? measurements[0] ?? null;
  const photos = data.entries.filter((e) => e.photoPath && data.photoUrls[e.photoPath]).reverse();
  const history = [...data.entries].reverse();
  const customSuggestions = [...new Set(data.entries.flatMap((e) => Object.keys(e.custom)))];
  const latest = series.at(-1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Laikotarpis" className="flex gap-1 rounded-full bg-card p-1 ring-1 ring-foreground/[0.06]">
          {RANGES.map((r) => (
            <button
              key={r.id}
              role="tab"
              type="button"
              aria-selected={range === r.id}
              onClick={() => setRange(r.id)}
              className={cn(
                "h-9 rounded-full px-3.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                range === r.id ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
        <Button onClick={() => setEditing("new")}>
          <Plus />
          Naujas matavimas
        </Button>
      </div>

      {/* Weight */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scale className="size-4 text-muted-foreground" aria-hidden />
            Svoris
          </CardTitle>
          <CardDescription>Rodoma 7 dienų vidurkio tendencija.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {series.length === 0 ? (
            <EmptyState icon={Scale} title="Šiuo laikotarpiu svėrimų nėra" body="Pasverkite ryte, panašiomis sąlygomis – kelis kartus per savaitę." />
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                <div>
                  <p className="text-xs text-muted-foreground">7 d. vidurkis</p>
                  <p className="tabular text-3xl font-semibold tracking-tight">
                    {n1(latest!.avgKg)} <span className="text-base font-normal text-muted-foreground">kg</span>
                  </p>
                </div>
                {change ? (
                  <div>
                    <p className="text-xs text-muted-foreground">Pokytis per {change.days} d.</p>
                    <p className="tabular text-lg font-semibold">{signed(change.kg, "kg")}</p>
                  </div>
                ) : null}
                <div>
                  <p className="text-xs text-muted-foreground">Svėrimų</p>
                  <p className="tabular text-lg font-semibold">{series.length}</p>
                </div>
              </div>
              {series.length > 1 ? <WeightChart data={series} /> : null}
              <p className="flex gap-2 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  Svoris per dieną natūraliai svyruoja 1–2 kg (vanduo, maistas, druska, miegas). Vienos dienos pokytis nerodo riebalų ar raumenų pokyčio –
                  žiūrėkite į kelių savaičių tendenciją.
                  {change && !change.reliable ? " Duomenų dar mažai, todėl tendencija nepatikima." : ""}
                  {data.isMinor ? " Augant svoris natūraliai didėja." : ""}
                </span>
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {weeks.length > 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Savaitės vidurkiai</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {weeks.map((w, i) => {
                const prev = weeks[i + 1];
                return (
                  <li key={w.weekStart} className="tabular flex items-baseline justify-between gap-3 py-2">
                    <span className="text-muted-foreground">nuo {fmtDate(w.weekStart)}</span>
                    <span>
                      <span className="font-medium">{n1(w.avgKg)} kg</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {prev ? signed(Math.round((w.avgKg - prev.avgKg) * 10) / 10, "kg") : ""} · {w.count} sv.
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* Measurements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ruler className="size-4 text-muted-foreground" aria-hidden />
            Matavimai
          </CardTitle>
          <CardDescription>
            Ūgis: {data.heightCm ? `${n1(data.heightCm)} cm` : "neįvestas"} ·{" "}
            <Link href="/settings" className="text-primary underline-offset-4 hover:underline">
              keisti
            </Link>
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {measurements.length === 0 ? (
            <EmptyState icon={Ruler} title="Matavimų šiuo laikotarpiu nėra" body="Juosmens, krūtinės, rankų ir šlaunų apimtys dažnai parodo pokyčius geriau nei svarstyklės." />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {measurements.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    aria-pressed={selected?.key === m.key}
                    onClick={() => setMetric(m.key)}
                    className={cn(
                      "rounded-2xl bg-muted p-3 text-left outline-none ring-1 ring-transparent transition-colors hover:bg-accent focus-visible:ring-ring",
                      selected?.key === m.key && "ring-primary/60",
                    )}
                  >
                    <span className="block truncate text-xs text-muted-foreground">{m.label}</span>
                    <span className="tabular mt-0.5 block font-semibold">
                      {n1(m.latest)} {m.unit}
                    </span>
                    <span className="tabular block text-xs text-muted-foreground">{m.change !== null ? signed(m.change, m.unit) : fmtDate(m.latestDate)}</span>
                  </button>
                ))}
              </div>
              {selected && selected.points.length > 1 ? (
                <div className="space-y-1">
                  <p className="text-sm font-medium">{selected.label}</p>
                  <MetricChart data={selected.points} unit={selected.unit} label={selected.label} />
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <PhotosCard entries={photos} urls={data.photoUrls} onAdd={() => setEditing("new")} />

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle>Įrašai</CardTitle>
          <CardDescription>Paspauskite, kad redaguotumėte ar ištrintumėte.</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Įrašų dar nėra.</p>
          ) : (
            <>
              <ul className="divide-y divide-border">
                {(showAll ? history : history.slice(0, 15)).map((e) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setEditing(e)}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span className="tabular w-24 shrink-0 text-xs text-muted-foreground">{fmtDate(e.date)}</span>
                      <span className="tabular min-w-0 flex-1 truncate text-sm">{entrySummary(e)}</span>
                      {e.photoPath ? <ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Su nuotrauka" /> : null}
                    </button>
                  </li>
                ))}
              </ul>
              {history.length > 15 && !showAll ? (
                <Button variant="ghost" className="mt-2 w-full" onClick={() => setShowAll(true)}>
                  Rodyti visus ({history.length})
                </Button>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <EntryDialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        entry={editing === "new" ? null : editing}
        today={today}
        userId={data.userId}
        photoUrls={data.photoUrls}
        customSuggestions={customSuggestions}
      />
    </div>
  );
}

function entrySummary(e: BodyEntry): string {
  const parts: string[] = [];
  if (e.weightKg !== null) parts.push(`${n1(e.weightKg)} kg`);
  if (e.bodyFatPct !== null) parts.push(`${n1(e.bodyFatPct)} %`);
  if (e.waistCm !== null) parts.push(`juosmuo ${n1(e.waistCm)}`);
  if (e.chestCm !== null) parts.push(`krūtinė ${n1(e.chestCm)}`);
  if (e.armCm !== null) parts.push(`ranka ${n1(e.armCm)}`);
  if (e.thighCm !== null) parts.push(`šlaunis ${n1(e.thighCm)}`);
  for (const [k, v] of Object.entries(e.custom)) parts.push(`${k.toLowerCase()} ${n1(v)}`);
  return parts.join(" · ") || (e.photoPath ? "Nuotrauka" : "—");
}

function PhotosCard({ entries, urls, onAdd }: { entries: BodyEntry[]; urls: Record<string, string>; onAdd: () => void }) {
  const [viewing, setViewing] = useState<BodyEntry | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const picked = compare.map((id) => entries.find((e) => e.id === id)).filter(Boolean) as BodyEntry[];

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="size-4 text-muted-foreground" aria-hidden />
            Nuotraukos
          </CardTitle>
          <CardDescription>Privačios, matomos tik jums.</CardDescription>
        </div>
        {entries.length >= 2 ? (
          <Button
            variant={comparing ? "default" : "secondary"}
            size="sm"
            onClick={() => {
              setComparing((c) => !c);
              setCompare([]);
            }}
          >
            <Columns2 />
            {comparing ? "Baigti" : "Palyginti"}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {entries.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title="Nuotraukų dar nėra"
            body="Fotografuokite toje pačioje vietoje, su ta pačia šviesa ir poza – taip lengviau palyginti."
            action={
              <Button variant="secondary" size="sm" onClick={onAdd}>
                <Plus />
                Pridėti
              </Button>
            }
          />
        ) : (
          <>
            {comparing ? <p className="text-xs text-muted-foreground">Pasirinkite dvi nuotraukas ({compare.length}/2).</p> : null}
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {entries.map((e) => {
                const sel = compare.includes(e.id);
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-pressed={comparing ? sel : undefined}
                      aria-label={`Nuotrauka ${fmtDate(e.date)}`}
                      onClick={() => {
                        if (!comparing) return setViewing(e);
                        setCompare((c) => (sel ? c.filter((x) => x !== e.id) : c.length < 2 ? [...c, e.id] : [c[1]!, e.id]));
                      }}
                      className={cn(
                        "relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-muted outline-none ring-2 ring-transparent focus-visible:ring-ring",
                        sel && "ring-primary",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL of a private file */}
                      <img src={urls[e.photoPath!]} alt="" loading="lazy" className="size-full object-cover" />
                      <span className="tabular absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-4 pb-1 text-left text-[11px] text-white">
                        {fmtDate(e.date)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>

      <Dialog open={viewing !== null || picked.length === 2} onOpenChange={(o) => !o && (setViewing(null), setCompare([]))}>
        <DialogContent className="max-w-[calc(100%-1rem)] rounded-3xl p-3 sm:max-w-3xl">
          <DialogHeader className="px-2 pt-1">
            <DialogTitle>{picked.length === 2 ? "Palyginimas" : viewing ? fmtDate(viewing.date) : ""}</DialogTitle>
            <DialogDescription className="sr-only">Progreso nuotrauka</DialogDescription>
          </DialogHeader>
          {picked.length === 2 ? (
            <div className="grid grid-cols-2 gap-2">
              {[...picked].sort((a, b) => a.date.localeCompare(b.date)).map((e) => (
                <figure key={e.id} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed URL */}
                  <img src={urls[e.photoPath!]} alt={`Nuotrauka ${fmtDate(e.date)}`} className="max-h-[70dvh] w-full rounded-xl object-contain" />
                  <figcaption className="tabular text-center text-xs text-muted-foreground">{fmtDate(e.date)}</figcaption>
                </figure>
              ))}
            </div>
          ) : viewing ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL
            <img src={urls[viewing.photoPath!]} alt={`Nuotrauka ${fmtDate(viewing.date)}`} className="max-h-[78dvh] w-full rounded-xl object-contain" />
          ) : null}
          <Button variant="secondary" className="sm:hidden" onClick={() => (setViewing(null), setCompare([]))}>
            <X />
            Uždaryti
          </Button>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
