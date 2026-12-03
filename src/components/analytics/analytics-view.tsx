"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, ChevronRight, FileText, Footprints, Loader2, Moon, Timer, Utensils } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/common/stat-card";
import { WeightChart } from "@/components/progress/progress-charts";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import type { AnalyticsData } from "@/server/dal/analytics";
import { generateWeeklyReport } from "@/server/actions/reports";
import { SeriesChart } from "./series-chart";

export const ANALYTICS_RANGES = [
  { days: 7, label: "7 d." },
  { days: 30, label: "30 d." },
  { days: 90, label: "90 d." },
] as const;

const fmtDate = (iso: string) => new Intl.DateTimeFormat("lt-LT", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const prevText = (v: number | null, unit = "") => (v === null ? "Ankstesniu laikotarpiu duomenų nėra" : `Ankstesniu laikotarpiu: ${formatNumber(v, { maximumFractionDigits: 1 })}${unit}`);

export function AnalyticsView({
  data,
  range,
  reports,
  lastWeek,
  aiConfigured,
}: {
  data: AnalyticsData;
  range: number;
  reports: Array<{ weekStart: string; model: string | null }>;
  lastWeek: { start: string; end: string };
  aiConfigured: boolean;
}) {
  const s = data.summary;
  const p = data.previous;
  const series = <K extends keyof AnalyticsData["days"][number]>(k: K) =>
    data.days.map((d) => ({ date: d.date, value: (d[k] as number | null) ?? null }));
  const hasLastWeek = reports.some((r) => r.weekStart === lastWeek.start);

  return (
    <div className="space-y-6">
      <nav aria-label="Laikotarpis" className="flex w-fit gap-1 rounded-full bg-card p-1 ring-1 ring-foreground/[0.06]">
        {ANALYTICS_RANGES.map((r) => (
          <Link
            key={r.days}
            href={`/analytics?range=${r.days}`}
            aria-current={range === r.days ? "page" : undefined}
            className={cn(
              "flex h-9 items-center rounded-full px-3.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              range === r.days ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {r.label}
          </Link>
        ))}
      </nav>

      <WeeklyReportsCard reports={reports} lastWeek={lastWeek} hasLastWeek={hasLastWeek} aiConfigured={aiConfigured} />

      <section aria-label="Suvestinė" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Vid. kcal" icon={Utensils} value={s.avgKcal === null ? null : formatNumber(s.avgKcal)} hint={`Įrašyta ${s.foodDays} d. iš ${s.days}`} />
        <StatCard label="Vid. baltymai" value={s.avgProtein === null ? null : formatNumber(s.avgProtein)} unit="g" hint={prevText(p.avgProtein, " g")} />
        <StatCard label="Vid. žingsniai" icon={Footprints} value={s.avgSteps === null ? null : formatNumber(s.avgSteps)} hint={prevText(p.avgSteps)} />
        <StatCard label="Aktyvios min." icon={Timer} value={formatNumber(s.mvpaMinutes)} hint={`Vid. ir didelio intensyvumo · ${prevText(p.mvpaMinutes).toLowerCase()}`} />
        <StatCard label="Treniruotės" value={String(s.workouts)} hint={`Apimtis ${formatNumber(s.volumeKg)} kg`} />
        <StatCard label="Vid. miegas" icon={Moon} value={s.avgSleep === null ? null : formatNumber(s.avgSleep)} unit="val." hint={prevText(p.avgSleep, " val.")} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Suvartota energija" desc="kcal per dieną (tik įrašytos dienos)">
          <SeriesChart data={series("kcal")} kind="bar" unit="kcal" label="Suvartota energija" />
        </ChartCard>
        <ChartCard title="Baltymai" desc="g per dieną">
          <SeriesChart data={series("protein")} kind="bar" unit="g" label="Baltymai" />
        </ChartCard>
        <ChartCard title="Skaidulos" desc="g per dieną">
          <SeriesChart data={series("fiber")} kind="bar" unit="g" label="Skaidulos" />
        </ChartCard>
        <ChartCard title="Žingsniai" desc="per dieną">
          <SeriesChart data={series("steps")} kind="bar" unit="žingsn." label="Žingsniai" />
        </ChartCard>
        <ChartCard title="Miegas" desc="valandos (iš rytinių apklausų)">
          <SeriesChart data={series("sleepHours")} kind="line" unit="val." label="Miegas" domain={[0, 12]} decimals={1} />
        </ChartCard>
        <ChartCard title="Energija" desc="1–5 (iš rytinių apklausų)">
          <SeriesChart data={series("energy")} kind="line" unit="/ 5" label="Energija" domain={[1, 5]} />
        </ChartCard>
        <ChartCard title="Treniruočių apimtis" desc="kg (svoris × kartojimai)">
          <SeriesChart data={series("volumeKg").map((d) => ({ ...d, value: d.value ? d.value : null }))} kind="bar" unit="kg" label="Treniruočių apimtis" />
        </ChartCard>
        <ChartCard title="Svoris" desc="7 dienų vidurkio tendencija">
          {data.weight.length > 1 ? <WeightChart data={data.weight} /> : <p className="py-8 text-center text-sm text-muted-foreground">Per mažai svėrimų tendencijai.</p>}
        </ChartCard>
      </div>
      <p className="text-xs text-muted-foreground">
        {fmtDate(data.from)} – {fmtDate(data.to)}. Neįrašytos dienos rodomos kaip tarpai, ne kaip nuliai.
      </p>
    </div>
  );
}

function ChartCard({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{desc}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function WeeklyReportsCard({
  reports,
  lastWeek,
  hasLastWeek,
  aiConfigured,
}: {
  reports: Array<{ weekStart: string; model: string | null }>;
  lastWeek: { start: string; end: string };
  hasLastWeek: boolean;
  aiConfigured: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="size-4 text-primary" aria-hidden />
          Savaitės ataskaitos
        </CardTitle>
        <CardDescription>Pasibaigusios savaitės (pirmadienis–sekmadienis) apžvalga.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!hasLastWeek ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary/10 p-4">
            <p className="text-sm">
              Paruošta: <span className="font-medium">{fmtDate(lastWeek.start)} – {fmtDate(lastWeek.end)}</span>
              {!aiConfigured ? <span className="block text-xs text-muted-foreground">AI nesukonfigūruotas – ataskaita bus sudaryta iš duomenų, be AI teksto.</span> : null}
            </p>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await generateWeeklyReport(lastWeek.start);
                  if (res.status === "error") return void toast.error(res.message ?? "Nepavyko.");
                  toast.success(res.message ?? "Paruošta.");
                  router.push(`/analytics/reports/${res.data!.weekStart}`);
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : <Bot />}
              {pending ? "Ruošiama…" : "Sukurti ataskaitą"}
            </Button>
          </div>
        ) : null}
        {reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ataskaitų dar nėra.</p>
        ) : (
          <ul className="divide-y divide-border">
            {reports.slice(0, 8).map((r) => (
              <li key={r.weekStart}>
                <Link
                  href={`/analytics/reports/${r.weekStart}`}
                  className="flex items-center gap-3 rounded-xl px-2 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="flex-1 text-sm">Savaitė nuo {fmtDate(r.weekStart)}</span>
                  <span className="text-xs text-muted-foreground">{r.model ? "AI" : "be AI"}</span>
                  <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
