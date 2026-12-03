import { describe, expect, it } from "vitest";
import { makeProfileSchema, validateStep, type ProfileInput } from "./profile";
import { planWeighIn } from "@/lib/calc/body";

const today = "2026-11-29";
const base: ProfileInput = {
  displayName: "  Ugnė ",
  dateOfBirth: "1998-04-10",
  sex: "female",
  heightCm: "168,5",
  weightKg: "61.2",
  bodyFatPct: "",
  activityLevel: "light",
  avgDailySteps: "8 000",
  workoutsPerWeek: "3",
  goals: ["build_muscle"],
  dietaryPreferences: ["vegetarian"],
  allergies: ["Pienas", "kiwi", "kiwi"],
};

describe("profile schema", () => {
  const schema = makeProfileSchema(today);

  it("parses form strings: decimal comma, spaces, empty optionals", () => {
    const r = schema.parse(base);
    expect(r).toMatchObject({
      displayName: "Ugnė",
      heightCm: 168.5,
      weightKg: 61.2,
      bodyFatPct: undefined,
      avgDailySteps: 8000,
      workoutsPerWeek: 3,
      allergies: ["Pienas", "kiwi"],
    });
  });

  it("requires core fields with Lithuanian messages", () => {
    const r = schema.safeParse({ ...base, heightCm: "", activityLevel: undefined, goals: [] });
    expect(r.success).toBe(false);
    if (!r.success) {
      const msgs = Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
      expect(msgs.heightCm).toBe("Įveskite ūgį.");
      expect(msgs.activityLevel).toBe("Pasirinkite aktyvumo lygį.");
      expect(msgs.goals).toBe("Pasirinkite bent vieną tikslą.");
    }
  });

  it("rejects out-of-range and non-numeric values", () => {
    expect(schema.safeParse({ ...base, heightCm: "17" }).success).toBe(false);
    expect(schema.safeParse({ ...base, weightKg: "abc" }).success).toBe(false);
    expect(schema.safeParse({ ...base, workoutsPerWeek: "3.5" }).success).toBe(false);
  });

  it("enforces minimum age (14) and no future birth dates", () => {
    expect(schema.safeParse({ ...base, dateOfBirth: "2013-01-01" }).success).toBe(false);
    expect(schema.safeParse({ ...base, dateOfBirth: "2027-01-01" }).success).toBe(false);
    expect(schema.safeParse({ ...base, dateOfBirth: "2012-11-29" }).success).toBe(true); // exactly 14
  });

  it("under 18: fat-loss goal is rejected, other goals fine", () => {
    const teen = { ...base, dateOfBirth: "2010-06-01" };
    const r = schema.safeParse({ ...teen, goals: ["lose_fat"] });
    expect(!r.success && r.error.issues[0]?.message).toMatch(/Iki 18 metų/);
    expect(schema.safeParse({ ...teen, goals: ["improve_fitness"] }).success).toBe(true);
  });

  it("adults may choose fat loss", () => {
    expect(schema.safeParse({ ...base, goals: ["lose_fat"] }).success).toBe(true);
  });
});

describe("wizard step validation", () => {
  it("only reports the current step's fields", () => {
    const errs = validateStep(0, { displayName: "", dateOfBirth: "", heightCm: "" }, today);
    expect(Object.keys(errs).sort()).toEqual(["dateOfBirth", "displayName"]);
  });

  it("applies the age rule on step 1 and the minor goal rule on the goals step", () => {
    expect(validateStep(0, { displayName: "A", dateOfBirth: "2015-01-01" }, today).dateOfBirth).toMatch(/nuo 14/);
    expect(validateStep(3, { dateOfBirth: "2010-01-01", goals: ["lose_fat"] }, today).goals).toMatch(/Iki 18/);
    expect(validateStep(3, { dateOfBirth: "1990-01-01", goals: ["lose_fat"] }, today)).toEqual({});
  });

  it("allergies step is optional", () => {
    expect(validateStep(4, { allergies: [] }, today)).toEqual({});
  });
});

describe("weigh-in planning", () => {
  const latest = { id: "m1", measuredOn: "2026-11-29", weightKg: 70, bodyFatPct: null };
  it("does nothing when unchanged", () => {
    expect(planWeighIn(latest, today, 70, null)).toEqual({ action: "none" });
  });
  it("updates today's row when changed", () => {
    expect(planWeighIn(latest, today, 69.5, null)).toEqual({ action: "update", id: "m1" });
  });
  it("inserts a new row on another day or when none exists", () => {
    expect(planWeighIn({ ...latest, measuredOn: "2026-11-20" }, today, 69.5, null)).toEqual({ action: "insert" });
    expect(planWeighIn(null, today, 70, null)).toEqual({ action: "insert" });
  });
});
