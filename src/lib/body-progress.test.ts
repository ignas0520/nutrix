import { describe, expect, it } from "vitest";
import { dailyWeights, measurementSummaries, trendChange, weeklyAverages, weightSeries, type BodyEntry } from "./body-progress";
import { bodyEntrySchema, isOwnPhotoPath } from "./validation/body";

const today = "2026-11-29";
let n = 0;
const e = (date: string, over: Partial<BodyEntry> = {}): BodyEntry => ({
  id: `id-${n++}`,
  date,
  weightKg: null,
  bodyFatPct: null,
  waistCm: null,
  chestCm: null,
  armCm: null,
  thighCm: null,
  custom: {},
  notes: null,
  photoPath: null,
  ...over,
});

describe("weight series", () => {
  it("averages several weigh-ins on the same day", () => {
    expect(dailyWeights([e("2026-11-28", { weightKg: 70 }), e("2026-11-28", { weightKg: 71 }), e("2026-11-27", { waistCm: 80 })])).toEqual([
      { date: "2026-11-28", weightKg: 70.5 },
    ]);
  });

  it("range filters points but the 7-day average still uses earlier data", () => {
    const entries = [e("2026-11-20", { weightKg: 72 }), e("2026-11-23", { weightKg: 71 }), e("2026-11-25", { weightKg: 70 }), e("2026-11-29", { weightKg: 70 })];
    const s = weightSeries(entries, "7", today);
    expect(s.map((p) => p.date)).toEqual(["2026-11-23", "2026-11-25", "2026-11-29"]);
    expect(s[0]).toMatchObject({ avgKg: 71.5, n: 2 }); // includes 11-20 from before the range
  });

  it("'all' keeps everything and never shows future dates", () => {
    expect(weightSeries([e("2025-01-01", { weightKg: 80 }), e("2026-12-01", { weightKg: 70 })], "all", today)).toHaveLength(1);
  });

  it("trend change compares averages, flags short spans", () => {
    const short = weightSeries([e("2026-11-26", { weightKg: 70 }), e("2026-11-29", { weightKg: 69 })], "30", today);
    expect(trendChange(short)).toMatchObject({ kg: -0.5, days: 3, reliable: false });
    expect(trendChange(short.slice(0, 1))).toBeNull();

    const long = Array.from({ length: 20 }, (_, i) => e(`2026-11-${String(i + 10).padStart(2, "0")}`, { weightKg: 75 - i * 0.1 }));
    const t = trendChange(weightSeries(long, "30", today))!;
    expect(t.reliable).toBe(true);
    expect(t.kg).toBeLessThan(0);
  });

  it("weekly averages, newest week first", () => {
    const w = weeklyAverages([e("2026-11-23", { weightKg: 70 }), e("2026-11-25", { weightKg: 71 }), e("2026-11-20", { weightKg: 72 })]);
    expect(w).toEqual([
      { weekStart: "2026-11-23", avgKg: 70.5, count: 2 },
      { weekStart: "2026-11-16", avgKg: 72, count: 1 },
    ]);
  });
});

describe("measurements", () => {
  it("summarises standard, body-fat and custom measurements with change", () => {
    const m = measurementSummaries(
      [e("2026-11-01", { waistCm: 82, custom: { Kaklas: 38 } }), e("2026-11-20", { waistCm: 80.5, bodyFatPct: 18 }), e("2026-11-28", { custom: { Kaklas: 38.5 } })],
      "all",
      today,
    );
    expect(m.map((x) => [x.label, x.latest, x.change])).toEqual([
      ["Juosmuo", 80.5, -1.5],
      ["Riebalai", 18, null],
      ["Kaklas", 38.5, 0.5],
    ]);
  });
});

describe("body entry validation", () => {
  it("needs at least one value", () => {
    expect(bodyEntrySchema.safeParse({ date: today }).success).toBe(false);
    expect(bodyEntrySchema.parse({ date: today, waistCm: "81,5" })).toMatchObject({ waistCm: 81.5, customRecord: {} });
  });
  it("custom measurements: named, unique, ranged", () => {
    expect(bodyEntrySchema.parse({ date: today, custom: [{ name: "Kaklas", value: "38,04" }] }).customRecord).toEqual({ Kaklas: 38 });
    expect(bodyEntrySchema.safeParse({ date: today, custom: [{ name: "A", value: 30 }, { name: "a", value: 31 }] }).success).toBe(false);
    expect(bodyEntrySchema.safeParse({ date: today, custom: [{ name: "", value: 30 }] }).success).toBe(false);
  });
  it("rejects out-of-range values", () => {
    expect(bodyEntrySchema.safeParse({ date: today, weightKg: "5" }).success).toBe(false);
    expect(bodyEntrySchema.safeParse({ date: today, armCm: "150" }).success).toBe(false);
  });
  it("photo paths must be inside the user's folder", () => {
    const uid = "11111111-1111-4111-8111-111111111111";
    expect(isOwnPhotoPath(`${uid}/2026-11-29-abc.jpg`, uid)).toBe(true);
    expect(isOwnPhotoPath(`22222222-2222-4222-8222-222222222222/x.jpg`, uid)).toBe(false);
    expect(isOwnPhotoPath(`${uid}/../x.jpg`, uid)).toBe(false);
    expect(isOwnPhotoPath(`${uid}/x.exe`, uid)).toBe(false);
  });
});
