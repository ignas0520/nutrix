"use client";

import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/i18n";
import type { WeightPoint } from "@/lib/body-progress";

const fmtShort = (iso: string) =>
  new Intl.DateTimeFormat("lt-LT", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const fmtLong = (iso: string) => {
  const s = new Intl.DateTimeFormat("lt-LT", { weekday: "short", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const kg = (n: number) => formatNumber(n, { maximumFractionDigits: 1 });

const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--muted-foreground)", fontSize: 11 } } as const;

function Tip({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl bg-popover px-3 py-2 text-xs shadow-lg ring-1 ring-foreground/10">{children}</div>;
}

/**
 * Daily weigh-ins (muted dots) + trailing 7-day average (lime line). Two
 * series → a legend; text uses text colours, the marks carry identity.
 */
export function WeightChart({ data }: { data: WeightPoint[] }) {
  return (
    <figure className="space-y-2">
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 rounded-full bg-primary" />
          7 dienų vidurkis
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2 rounded-full bg-muted-foreground" />
          Svėrimas
        </span>
      </figcaption>
      <div className="h-52 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={fmtShort} minTickGap={28} {...axis} />
            <YAxis
              width={44}
              domain={[(min: number) => Math.floor(min - 0.5), (max: number) => Math.ceil(max + 0.5)]}
              tickFormatter={(v: number) => kg(v)}
              tickCount={4}
              allowDecimals={false}
              {...axis}
            />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as WeightPoint | undefined;
                if (!active || !p) return null;
                return (
                  <Tip>
                    <p className="text-muted-foreground">{fmtLong(p.date)}</p>
                    <p className="tabular font-semibold">Vidurkis: {kg(p.avgKg)} kg</p>
                    <p className="tabular text-muted-foreground">Svėrimas: {kg(p.weightKg)} kg</p>
                  </Tip>
                );
              }}
            />
            <Line dataKey="weightKg" stroke="transparent" dot={{ r: 3, fill: "var(--muted-foreground)", strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            <Line dataKey="avgKg" stroke="var(--primary)" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Svoris ir 7 dienų vidurkis</caption>
        <thead>
          <tr>
            <th scope="col">Data</th>
            <th scope="col">Svėrimas, kg</th>
            <th scope="col">7 d. vidurkis, kg</th>
          </tr>
        </thead>
        <tbody>
          {data.map((p) => (
            <tr key={p.date}>
              <td>{p.date}</td>
              <td>{p.weightKg}</td>
              <td>{p.avgKg}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** One measurement over time (single series: no legend, the heading names it). */
export function MetricChart({ data, unit, label }: { data: Array<{ date: string; value: number }>; unit: string; label: string }) {
  return (
    <figure>
      <div className="h-40 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={fmtShort} minTickGap={28} {...axis} />
            <YAxis width={44} domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]} tickCount={4} allowDecimals={false} {...axis} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { date: string; value: number } | undefined;
                if (!active || !p) return null;
                return (
                  <Tip>
                    <p className="text-muted-foreground">{fmtLong(p.date)}</p>
                    <p className="tabular font-semibold">
                      {kg(p.value)} {unit}
                    </p>
                  </Tip>
                );
              }}
            />
            <Line dataKey="value" stroke="var(--primary)" strokeWidth={2} dot={{ r: 4, fill: "var(--primary)", stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((p) => (
            <tr key={p.date}>
              <td>{p.date}</td>
              <td>
                {p.value} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
