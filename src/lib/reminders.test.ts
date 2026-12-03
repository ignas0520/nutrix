import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDERS, dueReminders, parseReminders, vilniusNow, type ReminderState } from "./reminders";

const none: ReminderState = { waterLogged: false, morningDone: false, eveningDone: false, workoutToday: false, reportDone: false };
const on = { ...DEFAULT_REMINDERS, enabled: true, workout: { on: true, time: "17:00", days: [1, 3, 5] } };

describe("dueReminders", () => {
  it("shows nothing while reminders are switched off (the default)", () => {
    expect(dueReminders(DEFAULT_REMINDERS, { weekday: 1, hhmm: "22:00" }, none)).toEqual([]);
  });
  it("shows only reminders whose time has passed and that aren't logged", () => {
    expect(dueReminders(on, { weekday: 2, hhmm: "08:00" }, none)).toEqual([]);
    expect(dueReminders(on, { weekday: 2, hhmm: "10:00" }, none).map((r) => r.id)).toEqual(["morning"]);
    expect(dueReminders(on, { weekday: 2, hhmm: "15:00" }, none).map((r) => r.id)).toEqual(["water"]);
    expect(dueReminders(on, { weekday: 2, hhmm: "15:00" }, { ...none, waterLogged: true })).toEqual([]);
  });
  it("respects workout days, each switch and the weekly review day", () => {
    expect(dueReminders(on, { weekday: 3, hhmm: "18:00" }, { ...none, waterLogged: true }).map((r) => r.id)).toEqual(["workout"]);
    expect(dueReminders({ ...on, workout: { ...on.workout, on: false } }, { weekday: 3, hhmm: "18:00" }, { ...none, waterLogged: true })).toEqual([]);
    expect(dueReminders(on, { weekday: 1, hhmm: "11:00" }, { ...none, morningDone: true }).map((r) => r.id)).toEqual(["review"]);
  });
});

describe("parseReminders / vilniusNow", () => {
  it("falls back to defaults for invalid data", () => {
    expect(parseReminders({ water: { on: true, time: "25:00" } })).toEqual(DEFAULT_REMINDERS);
    expect(parseReminders({ enabled: true }).enabled).toBe(true);
  });
  it("reads Vilnius wall-clock time", () => {
    // 2026-12-03 is a Thursday; 10:30 UTC = 12:30 in Vilnius (UTC+2 in winter)
    expect(vilniusNow(new Date("2026-12-03T10:30:00Z"))).toEqual({ weekday: 4, hhmm: "12:30" });
  });
});
