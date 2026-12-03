import { z } from "zod";

/**
 * Reminder settings + which reminders are due right now. Reminders are shown
 * INSIDE the app (dashboard banner) when it is opened after the chosen time and
 * the thing isn't logged yet. There are no push notifications: those need a
 * push service + scheduler (see docs/REMINDERS.md). Nothing here claims a
 * notification was sent.
 */

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "Laikas formatu VV:MM." });

export const reminderSettingsSchema = z.object({
  enabled: z.boolean(),
  water: z.object({ on: z.boolean(), time }),
  workout: z.object({ on: z.boolean(), time, days: z.array(z.number().int().min(1).max(7)).max(7) }), // 1 = Monday
  checkin: z.object({ on: z.boolean(), morning: time, evening: time }),
  review: z.object({ on: z.boolean(), weekday: z.number().int().min(1).max(7), time }),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;

/** Everything off until the user switches reminders on. */
export const DEFAULT_REMINDERS: ReminderSettings = {
  enabled: false,
  water: { on: true, time: "14:00" },
  workout: { on: false, time: "17:00", days: [1, 3, 5] },
  checkin: { on: true, morning: "09:00", evening: "21:00" },
  review: { on: true, weekday: 1, time: "10:00" },
};

export function parseReminders(raw: unknown): ReminderSettings {
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) return DEFAULT_REMINDERS;
  const p = reminderSettingsSchema.safeParse({ ...DEFAULT_REMINDERS, ...(raw as Record<string, unknown>) });
  return p.success ? p.data : DEFAULT_REMINDERS;
}

export interface ReminderState {
  waterLogged: boolean;
  morningDone: boolean;
  eveningDone: boolean;
  workoutToday: boolean;
  /** Last completed week's report already exists. */
  reportDone: boolean;
}

export interface DueReminder {
  id: "water" | "workout" | "morning" | "evening" | "review";
  text: string;
  href: string;
}

export const WEEKDAYS = ["Pr", "An", "Tr", "Kt", "Pn", "Št", "Sk"] as const;

/** `now` is Vilnius wall-clock time: weekday 1–7 (Mon–Sun) and "HH:MM". */
export function dueReminders(s: ReminderSettings, now: { weekday: number; hhmm: string }, st: ReminderState): DueReminder[] {
  if (!s.enabled) return [];
  const after = (t: string) => now.hhmm >= t;
  const out: DueReminder[] = [];
  if (s.checkin.on && after(s.checkin.morning) && !st.morningDone && now.hhmm < "14:00")
    out.push({ id: "morning", text: "Kaip miegojote? Rytinė savijauta užtruks minutę.", href: "/checkin?tab=morning" });
  if (s.water.on && after(s.water.time) && !st.waterLogged) out.push({ id: "water", text: "Vanduo šiandien dar neįrašytas.", href: "/dashboard" });
  if (s.workout.on && s.workout.days.includes(now.weekday) && after(s.workout.time) && !st.workoutToday)
    out.push({ id: "workout", text: "Šiandien planavote treniruotę. Jei keičiasi planai – nieko tokio.", href: "/workouts" });
  if (s.checkin.on && after(s.checkin.evening) && !st.eveningDone) out.push({ id: "evening", text: "Vakarinė savijauta: kaip praėjo diena?", href: "/checkin?tab=evening" });
  if (s.review.on && now.weekday === s.review.weekday && after(s.review.time) && !st.reportDone)
    out.push({ id: "review", text: "Praėjusios savaitės apžvalga paruošta peržiūrėti.", href: "/analytics" });
  return out;
}

/** Current Vilnius weekday (1–7) and HH:MM. */
export function vilniusNow(date = new Date()): { weekday: number; hhmm: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Vilnius", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { weekday: weekday || 1, hhmm: `${get("hour").replace("24", "00")}:${get("minute")}` };
}
