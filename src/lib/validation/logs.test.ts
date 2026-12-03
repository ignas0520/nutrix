import { describe, expect, it } from "vitest";
import { stepsSchema, waterSchema, weightSchema } from "./logs";

describe("quick-log validation", () => {
  it("water: whole ml, 1–3000", () => {
    expect(waterSchema.parse({ ml: "330" }).ml).toBe(330);
    expect(waterSchema.safeParse({ ml: "0" }).success).toBe(false);
    expect(waterSchema.safeParse({ ml: "3500" }).success).toBe(false);
    expect(waterSchema.safeParse({ ml: "2,5" }).success).toBe(false);
  });
  it("steps: accepts Lithuanian thousands spacing, rejects negatives", () => {
    expect(stepsSchema.parse({ steps: "12 000" }).steps).toBe(12000);
    expect(stepsSchema.parse({ steps: 0 }).steps).toBe(0);
    expect(stepsSchema.safeParse({ steps: "-5" }).success).toBe(false);
    expect(stepsSchema.safeParse({ steps: "" }).success).toBe(false);
  });
  it("weight: decimal comma, rounded to 0.01", () => {
    expect(weightSchema.parse({ weightKg: "72,456" }).weightKg).toBe(72.46);
    expect(weightSchema.safeParse({ weightKg: "10" }).success).toBe(false);
  });
});
