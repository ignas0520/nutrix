import { describe, expect, it } from "vitest";
import { allDone, startSteps } from "./start-checklist";

const none = { hasGoals: false, hasFood: false, hasScan: false, hasWater: false, hasCheckin: false, hasWorkout: false };

describe("startSteps", () => {
  it("marks steps done only from real records", () => {
    const s = startSteps({ ...none, hasFood: true, hasWater: true });
    expect(s.filter((x) => x.done).map((x) => x.id)).toEqual(["hasFood", "hasWater"]);
    expect(allDone(s)).toBe(false);
  });
  it("is complete when every step has a record (targets have their own card)", () => {
    expect(allDone(startSteps({ ...none, hasFood: true, hasScan: true, hasWater: true, hasCheckin: true, hasWorkout: true }))).toBe(true);
  });
});
