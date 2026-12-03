import { describe, expect, it } from "vitest";
import { activityMinutes, buildEnergyOverview } from "./energy-overview";
import { activitySchema, stepsForDateSchema } from "./validation/activity";
import { summarizeActivity } from "./calc/activity";
import { agePolicy } from "./safety/age";

const today = "2026-11-29";
const week = { mvpaMinutes: 120, daysWithSteps: 5, avgSteps: 8000 };
const base = (dob: string | null, steps = 12000) => ({
  policy: agePolicy(dob, today),
  weightKg: 70,
  heightCm: 175,
  sex: "male" as const,
  activityLevel: "light" as const,
  activity: summarizeActivity({ steps, baselineSteps: 6000, weightKg: 70, activities: [] }),
  todayMinutes: { mvpa: 45, light: 20 },
  week,
  intakeKcal: 1800,
});

describe("energy overview", () => {
  it("adult: total = baseline + additional, as ranges", () => {
    const o = buildEnergyOverview(base("1995-01-01"));
    expect(o.kind).toBe("adult_estimate");
    if (o.kind === "adult_estimate") {
      expect(o.total.mid).toBe(o.baseline.mid + o.additional.mid);
      expect(o.total.low).toBeLessThan(o.total.high);
      expect(o.guideline).toMatchObject({ low: 150, high: 300, current: 120, met: false });
    }
  });

  it("adult with very low logged intake gets a 'maybe not everything logged' note", () => {
    const o = buildEnergyOverview({ ...base("1995-01-01"), intakeKcal: 400 });
    expect(o.notes.some((n) => n.includes("ne viską įrašėte"))).toBe(true);
  });

  it("minor: no kcal numbers at all, only activity guidance (60 min/day)", () => {
    const o = buildEnergyOverview(base("2010-05-01"));
    expect(o.kind).toBe("no_numbers");
    expect(o).not.toHaveProperty("total");
    expect(o).not.toHaveProperty("baseline");
    expect(o.guideline).toMatchObject({ low: 60, high: null, current: 45, met: false });
    expect(o.notes[0]).toMatch(/neskaičiuoja kalorijų/);
  });

  it("unknown age behaves like the safe path", () => {
    expect(buildEnergyOverview(base(null)).kind).toBe("no_numbers");
  });

  it("missing weight/height gives no numbers rather than guesses", () => {
    const o = buildEnergyOverview({ ...base("1995-01-01"), weightKg: null });
    expect(o).toMatchObject({ kind: "no_numbers", reason: "missing_data" });
  });

  it("splits minutes by intensity", () => {
    expect(
      activityMinutes([
        { durationMin: 30, intensity: "light" },
        { durationMin: 45, intensity: "moderate" },
        { durationMin: 20, intensity: "vigorous" },
      ]),
    ).toEqual({ mvpa: 65, light: 30 });
  });
});

describe("activity validation", () => {
  const ok = { date: today, type: "pe_class", durationMin: "45", intensity: "moderate", stepsIncluded: true };

  it("parses a PE class", () => {
    expect(activitySchema.parse(ok)).toMatchObject({ type: "pe_class", durationMin: 45, stepsIncluded: true, notes: null });
  });

  it("'other' requires a name", () => {
    const r = activitySchema.safeParse({ ...ok, type: "other" });
    expect(!r.success && r.error.issues[0]?.message).toMatch(/kokia tai veikla/);
    expect(activitySchema.safeParse({ ...ok, type: "other", customName: "Šokiai" }).success).toBe(true);
  });

  it("drops the steps-included flag for activities not done on foot", () => {
    expect(activitySchema.parse({ ...ok, type: "cycling", stepsIncluded: true }).stepsIncluded).toBeNull();
  });

  it("rejects bad durations", () => {
    expect(activitySchema.safeParse({ ...ok, durationMin: "0" }).success).toBe(false);
    expect(activitySchema.safeParse({ ...ok, durationMin: "700" }).success).toBe(false);
    expect(activitySchema.safeParse({ ...ok, durationMin: "12,5" }).success).toBe(false);
  });

  it("steps for any date", () => {
    expect(stepsForDateSchema.parse({ date: "2026-11-20", steps: "12 000" }).steps).toBe(12000);
  });
});
