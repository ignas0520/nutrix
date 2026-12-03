import Link from "next/link";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/i18n";
import { addDays } from "@/lib/date";
import type { MorningRecord } from "@/lib/checkins";

const DAYS = 14;

/**
 * Last 14 days of morning check-ins as small bars. Observational only: no
 * scores, no interpretation. Missing days stay empty (never filled with 0).
 */
export function WellbeingTrend({ date, records }: { date: string; records: MorningRecord[] }) {
  const byDay = new Map(records.map((r) => [r.date, r]));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(date, i - (DAYS - 1)));
  const logged = days.filter((d) => byDay.has(d)).length;

  const rows: Array<{ key: "sleepHours" | "energy" | "soreness"; label: string; max: number; unit: string }> = [
    { key: "sleepHours", label: "Miegas", max: 10, unit: " val." },
    { key: "energy", label: "Energija", max: 5, unit: "/5" },
    { key: "soreness", label: "Raumenų maudimas", max: 5, unit: "/5" },
  ];

  return (
    <section aria-labelledby="trend" className="space-y-4 rounded-3xl bg-card p-4 ring-1 ring-foreground/[0.06] sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="trend" className="text-sm font-medium">
          Savijauta per {DAYS} d.
        </h2>
        <Link href="/analytics" className="text-xs text-primary underline-offset-4 hover:underline">
          Daugiau analitikoje
        </Link>
      </div>
      {logged < 2 ? (
        <p className="text-sm text-muted-foreground">Kol kas per mažai įrašų tendencijai. Užpildykite rytinę apklausą kelias dienas – čia matysite miegą, energiją ir maudimą.</p>
      ) : (
        <>
          {rows.map((row) => {
            const vals = days.map((d) => byDay.get(d)?.[row.key] ?? null);
            const present = vals.filter((v): v is number => v !== null);
            const avg = present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
            return (
              <div key={row.key} className="space-y-1.5">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="tabular">{avg !== null ? `vid. ${formatNumber(avg, { maximumFractionDigits: 1 })}${row.unit}` : "—"}</span>
                </div>
                <ol className="flex h-10 items-end gap-1" aria-label={`${row.label} per ${DAYS} d.`}>
                  {vals.map((v, i) => (
                    <li
                      key={days[i]}
                      title={`${days[i]}: ${v === null ? "neįrašyta" : `${formatNumber(v)}${row.unit}`}`}
                      className={cn("flex-1 rounded-t-[3px]", v === null ? "h-1 bg-muted" : i === DAYS - 1 ? "bg-primary" : "bg-primary/55")}
                      style={v === null ? undefined : { height: `${Math.max(8, (Math.min(v, row.max) / row.max) * 100)}%` }}
                    />
                  ))}
                </ol>
              </div>
            );
          })}
          <p className="text-[11px] text-muted-foreground">
            Įrašyta {logged} d. iš {DAYS}. Tai jūsų pačių įvertinimai, ne diagnozė. Jei skausmas neįprastas, stiprėja ar nepraeina – pasitarkite su gydytoju ar kineziterapeutu.
          </p>
        </>
      )}
    </section>
  );
}
