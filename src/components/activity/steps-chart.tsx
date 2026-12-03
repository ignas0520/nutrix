"use client";

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/i18n";
import type { StepPoint } from "@/server/dal/activity";

const fmtDay = (iso: string) => String(Number(iso.slice(8, 10)));
const fmtLong = (iso: string) => {
  const s = new Intl.DateTimeFormat("lt-LT", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * 14-day step history: one series (no legend — the heading names it), lime
 * bars with 4 px rounded tops on the baseline, dashed reference line for the
 * user's usual day. Days without a record have no bar (not a zero).
 */
export function StepsChart({ data, baseline }: { data: StepPoint[]; baseline: number }) {
  const hasData = data.some((d) => d.steps !== null);
  return (
    <figure className="space-y-2">
      <figcaption className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">Žingsniai per 14 dienų</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden className="inline-block w-4 border-t border-dashed border-muted-foreground" />
          įprasta diena
        </span>
      </figcaption>
      {hasData ? (
        <div className="h-40 w-full" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -12 }} barCategoryGap={3}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="date"
                tickFormatter={fmtDay}
                tickLine={false}
                axisLine={false}
                interval={0}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={44}
                tickCount={3}
                allowDecimals={false}
                tickFormatter={(v: number) => (v >= 1000 ? `${formatNumber(v / 1000, { maximumFractionDigits: 1 })}k` : String(v))}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: "var(--accent)", opacity: 0.5 }}
                content={({ active, payload }) => {
                  const p = payload?.[0]?.payload as StepPoint | undefined;
                  if (!active || !p) return null;
                  return (
                    <div className="rounded-xl bg-popover px-3 py-2 text-xs shadow-lg ring-1 ring-foreground/10">
                      <p className="text-muted-foreground">{fmtLong(p.date)}</p>
                      <p className="tabular font-semibold">{p.steps === null ? "Neįrašyta" : `${formatNumber(p.steps)} žingsn.`}</p>
                    </div>
                  );
                }}
              />
              <ReferenceLine y={baseline} stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth={1} />
              <Bar dataKey="steps" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">Kai įrašysite žingsnius, čia matysite jų istoriją.</p>
      )}
      {/* Text alternative for screen readers */}
      <table className="sr-only">
        <caption>Žingsniai per 14 dienų</caption>
        <thead>
          <tr>
            <th scope="col">Diena</th>
            <th scope="col">Žingsniai</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.steps === null ? "neįrašyta" : d.steps}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
