"use client";

import { useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Dumbbell, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Markdown } from "@/components/coach/markdown";
import { formatNumber } from "@/i18n";
import type { PeriodSummary } from "@/lib/analytics";
import type { WeeklyReport } from "@/server/dal/analytics";
import { generateWeeklyReport } from "@/server/actions/reports";

const fmtDate = (iso: string) => new Intl.DateTimeFormat("lt-LT", { month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

type Row = { label: string; get: (s: PeriodSummary) => number | null; unit?: string; total?: (s: PeriodSummary) => string };
const ROWS: Row[] = [
  { label: "Vidutinis miegas", get: (s) => s.avgSleep, unit: " val." },
  { label: "Miego kokybė", get: (s) => s.avgSleepQuality, unit: "/5" },
  { label: "Energija", get: (s) => s.avgEnergy, unit: "/5" },
  { label: "Raumenų skausmas", get: (s) => s.avgSoreness, unit: "/5" },
  { label: "Vid. žingsniai", get: (s) => s.avgSteps },
  { label: "Aktyvios min.", get: (s) => s.mvpaMinutes },
  { label: "Kūno kultūra", get: (s) => s.peSessions, unit: " k." },
  { label: "Treniruotės", get: (s) => s.workouts },
  { label: "Apimtis", get: (s) => s.volumeKg, unit: " kg" },
  { label: "Maisto įrašų dienos", get: (s) => s.foodDays, unit: "/7" },
  { label: "Vid. kcal", get: (s) => s.avgKcal },
  { label: "Vid. baltymai", get: (s) => s.avgProtein, unit: " g" },
  { label: "Vid. skaidulos", get: (s) => s.avgFiber, unit: " g" },
  { label: "Svėrimai", get: (s) => s.weighIns },
];

const show = (v: number | null, unit = "") => (v === null ? "—" : `${formatNumber(v, { maximumFractionDigits: 1 })}${unit}`);

export function ReportView({ report }: { report: WeeklyReport }) {
  const [pending, start] = useTransition();
  const m = report.metrics;
  return (
    <div className="space-y-5">
      <Link href="/analytics" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Analitika
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-primary">Savaitės ataskaita</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {fmtDate(report.weekStart)} – {fmtDate(addDays(report.weekStart, 6))}
          </h1>
        </div>
        <Button
          variant="secondary"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await generateWeeklyReport(report.weekStart);
              if (res.status === "error") toast.error(res.message ?? "Nepavyko.");
              else toast.success(res.message ?? "Atnaujinta.");
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          Atnaujinti
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="size-4 text-primary" aria-hidden />
            {report.model ? "AI apžvalga" : "Apžvalga pagal duomenis"}
          </CardTitle>
          <CardDescription>
            {report.model ? "Sugeneruota AI pagal savaitės metrikas. Tai ne medicininė konsultacija." : "Sudaryta iš jūsų įrašų, be AI."}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm leading-relaxed">
          <Markdown text={report.reportMd} />
        </CardContent>
      </Card>

      {m ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Savaitės metrikos</CardTitle>
              <CardDescription>Tik įrašyti duomenys. Neįrašytos dienos į vidurkius neįtrauktos.</CardDescription>
            </CardHeader>
            <CardContent>
              <table className="tabular w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="pb-2 font-normal">Rodiklis</th>
                    <th scope="col" className="pb-2 text-right font-normal">Ši savaitė</th>
                    <th scope="col" className="pb-2 text-right font-normal">Praėjusi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {ROWS.map((r) => (
                    <tr key={r.label}>
                      <th scope="row" className="py-2 text-left font-normal text-muted-foreground">
                        {r.label}
                      </th>
                      <td className="py-2 text-right font-medium">{show(r.get(m.cur), r.unit)}</td>
                      <td className="py-2 text-right text-muted-foreground">{m.prev ? show(r.get(m.prev), r.unit) : "—"}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="py-2 text-left font-normal text-muted-foreground">
                      Svorio tendencija
                    </th>
                    <td className="py-2 text-right font-medium" colSpan={2}>
                      {m.weightTrendKg === null ? "—" : `${m.weightTrendKg > 0 ? "+" : ""}${formatNumber(m.weightTrendKg, { maximumFractionDigits: 1 })} kg (7 d. vidurkis)`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </CardContent>
          </Card>
          {m.exerciseProgress.length ? (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Dumbbell className="size-4 text-muted-foreground" aria-hidden />
                  Pratimų progresas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="tabular space-y-2 text-sm">
                  {m.exerciseProgress.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
