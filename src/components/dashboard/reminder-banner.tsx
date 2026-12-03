"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { dueReminders, vilniusNow, type DueReminder, type ReminderSettings, type ReminderState } from "@/lib/reminders";

const KEY = "nutrix.reminders.dismissed";

/** Due reminders shown when the app is opened. Dismissed ones stay hidden for the rest of the day (this browser). */
export function ReminderBanner({ settings, state, today }: { settings: ReminderSettings; state: ReminderState; today: string }) {
  const [due, setDue] = useState<DueReminder[]>([]);

  useEffect(() => {
    const compute = () => {
      let dismissed: string[] = [];
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as { day?: string; ids?: string[] } | null;
        if (raw?.day === today && Array.isArray(raw.ids)) dismissed = raw.ids;
      } catch {
        /* storage blocked: nothing dismissed */
      }
      setDue(dueReminders(settings, vilniusNow(), state).filter((r) => !dismissed.includes(r.id)));
    };
    const t = setTimeout(compute, 0);
    const id = setInterval(compute, 60_000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [settings, state, today]);

  if (due.length === 0) return null;
  const dismiss = (id: string) => {
    setDue((d) => d.filter((r) => r.id !== id));
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as { day?: string; ids?: string[] } | null;
      const ids = raw?.day === today && Array.isArray(raw.ids) ? raw.ids : [];
      localStorage.setItem(KEY, JSON.stringify({ day: today, ids: [...ids, id] }));
    } catch {
      /* ignore */
    }
  };

  return (
    <ul aria-label="Priminimai" className="space-y-2">
      {due.map((r) => (
        <li key={r.id} className="flex items-center gap-2 rounded-2xl bg-card p-2 pl-3 ring-1 ring-primary/25">
          <Bell className="size-4 shrink-0 text-primary" aria-hidden />
          <Link href={r.href} className="min-w-0 flex-1 py-1.5 text-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
            {r.text}
          </Link>
          <button
            type="button"
            onClick={() => dismiss(r.id)}
            aria-label="Paslėpti šiandien"
            className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-4" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
