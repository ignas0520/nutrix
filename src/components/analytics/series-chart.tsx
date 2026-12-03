"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/i18n";

export interface Point {
  date: string;
  value: number | null;
}

const fmtShort = (iso: string) =>
  new Intl.DateTimeFormat("lt-LT", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
const fmtLong = (iso: string) => {
  const s = new Intl.DateTimeFormat("lt-LT", { weekday: "short", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const axis = { tickLine: false, axisLine: false, tick: { fill: "var(--muted-foreground)", fontSize: 11 } } as const;
const compact = (v: number) => (Math.abs(v) >= 1000 ? `${formatNumber(v / 1000, { maximumFractionDigits: 1 })}k` : formatNumber(v, { maximumFractionDigits: 1 }));

/**
 * One series over days. Single series → no legend (the card title names it).
 * Days without a record are gaps (no bar / broken line), never zeros.
 */
export function SeriesChart({
  data,
  kind,
  unit,
  label,
  domain,
  decimals = 0,
}: {
  data: Point[];
  kind: "bar" | "line";
  unit: string;
  label: string;
  domain?: [number, number];
  decimals?: number;
}) {
  const hasData = data.some((d) => d.value !== null);
  if (!hasData) return <p className="py-8 text-center text-sm text-muted-foreground">Šiuo laikotarpiu įrašų nėra.</p>;
  const tooltip = (
    <Tooltip
      cursor={kind === "bar" ? { fill: "var(--accent)", opacity: 0.5 } : { stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
      content={({ active, payload }) => {
        const p = payload?.[0]?.payload as Point | undefined;
        if (!active || !p) return null;
        return (
          <div className="rounded-xl bg-popover px-3 py-2 text-xs shadow-lg ring-1 ring-foreground/10">
            <p className="text-muted-foreground">{fmtLong(p.date)}</p>
            <p className="tabular font-semibold">{p.value === null ? "Neįrašyta" : `${formatNumber(p.value, { maximumFractionDigits: decimals })} ${unit}`}</p>
          </div>
        );
      }}
    />
  );
  const common = { data, margin: { top: 8, right: 8, bottom: 0, left: -8 } };
  const x = <XAxis dataKey="date" tickFormatter={fmtShort} minTickGap={24} {...axis} />;
  const y = <YAxis width={44} tickCount={3} allowDecimals={false} domain={domain ?? [0, "auto"]} tickFormatter={compact} {...axis} />;
  return (
    <figure>
      <div className="h-40 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          {kind === "bar" ? (
            <BarChart {...common} barCategoryGap={data.length > 40 ? 1 : 3}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              {x}
              {y}
              {tooltip}
              <Bar dataKey="value" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
            </BarChart>
          ) : (
            <LineChart {...common}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              {x}
              {y}
              {tooltip}
              <Line dataKey="value" stroke="var(--primary)" strokeWidth={2} connectNulls={false} dot={{ r: 3, fill: "var(--primary)", strokeWidth: 0 }} activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }} isAnimationActive={false} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.value === null ? "neįrašyta" : `${d.value} ${unit}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
