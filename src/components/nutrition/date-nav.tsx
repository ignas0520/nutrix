import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, APP_TIMEZONE } from "@/lib/date";
import { cn } from "@/lib/utils";

function label(date: string, today: string): string {
  if (date === today) return "Šiandien";
  if (date === addDays(today, -1)) return "Vakar";
  const d = new Date(`${date}T12:00:00Z`);
  const s = new Intl.DateTimeFormat("lt-LT", { weekday: "long", month: "long", day: "numeric", timeZone: APP_TIMEZONE }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const btn =
  "grid size-11 place-items-center rounded-xl bg-card ring-1 ring-foreground/[0.06] outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50";

export function DateNav({ date, today, basePath = "/nutrition" }: { date: string; today: string; basePath?: string }) {
  const isToday = date >= today;
  return (
    <div className="flex items-center gap-2">
      <Link href={`${basePath}?date=${addDays(date, -1)}`} aria-label="Ankstesnė diena" className={btn}>
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <div className="flex-1 text-center">
        <p className="font-semibold">{label(date, today)}</p>
        {date !== today ? (
          <Link href={basePath} className="text-xs text-primary underline-offset-4 hover:underline">
            Grįžti į šiandieną
          </Link>
        ) : (
          <p className="tabular text-xs text-muted-foreground">{date}</p>
        )}
      </div>
      {isToday ? (
        <span aria-hidden className={cn(btn, "pointer-events-none opacity-30")}>
          <ChevronRight className="size-5" />
        </span>
      ) : (
        <Link href={`${basePath}?date=${addDays(date, 1)}`} aria-label="Kita diena" className={btn}>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      )}
    </div>
  );
}
