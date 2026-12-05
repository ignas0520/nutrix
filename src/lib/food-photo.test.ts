import { describe, expect, it } from "vitest";
import { FOOD_PHOTO_TASK, roundGrams, parseImageDataUrl, photoLimitCheck, sanePer100, sanitizeAnalysis, savePhotoItemsSchema, MAX_PHOTO_ITEMS } from "./food-photo";

const item = (over: Record<string, unknown> = {}) => ({
  name: "Virti ryžiai",
  search_term: "ryžiai",
  grams: 182,
  kcal_100g: 130,
  protein_100g: 2.7,
  carbs_100g: 28,
  fat_100g: 0.3,
  fiber_100g: 0.4,
  confidence: "medium",
  note: "",
  ...over,
});
const json = (items: unknown[], extra: Record<string, unknown> = {}) => JSON.stringify({ is_food: true, items, note: "", ...extra });

describe("sanitizeAnalysis", () => {
  it("maps model fields and rounds grams to 5 g", () => {
    const a = sanitizeAnalysis(json([item()]));
    expect(a.isFood).toBe(true);
    expect(a.items[0]).toMatchObject({ name: "Virti ryžiai", searchTerm: "ryžiai", grams: 180, confidence: "medium" });
    expect(a.items[0]!.per100).toEqual({ kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 });
  });

  it("clamps impossible portions and values", () => {
    const a = sanitizeAnalysis(json([item({ grams: -40, kcal_100g: 5000 }), item({ grams: 99999 })]));
    expect(a.items[0]!.grams).toBe(1);
    expect(a.items[0]!.per100.kcal).toBe(900);
    expect(a.items[1]!.grams).toBe(2000);
  });

  it("drops nameless items and caps the list", () => {
    const many = Array.from({ length: MAX_PHOTO_ITEMS + 5 }, () => item());
    expect(sanitizeAnalysis(json([item({ name: "   " }), ...many])).items).toHaveLength(MAX_PHOTO_ITEMS);
  });

  it("treats an empty item list as not food", () => {
    expect(sanitizeAnalysis(json([], { is_food: true })).isFood).toBe(false);
  });

  it("throws on malformed output", () => {
    expect(() => sanitizeAnalysis("not json")).toThrow();
    expect(() => sanitizeAnalysis(JSON.stringify({ items: [] }))).toThrow();
  });
});

describe("sanePer100", () => {
  it("scales macros down so they never exceed 100 g", () => {
    const p = sanePer100({ kcal: 500, protein: 60, carbs: 60, fat: 30, fiber: 50 });
    expect(p.protein + p.carbs + p.fat + (p.fiber ?? 0)).toBeLessThanOrEqual(100.2);
  });
});

describe("parseImageDataUrl", () => {
  it("accepts a JPEG data URL", () => {
    const r = parseImageDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    expect(r).toEqual({ ok: true, mediaType: "image/jpeg", base64: "/9j/4AAQSkZJRg==" });
  });
  it("rejects other types, junk and oversized images", () => {
    expect(parseImageDataUrl("data:image/gif;base64,R0lGOD").ok).toBe(false);
    expect(parseImageDataUrl("data:image/jpeg;base64,<script>").ok).toBe(false);
    expect(parseImageDataUrl(`data:image/jpeg;base64,${"A".repeat(900_004)}`).ok).toBe(false);
    expect(parseImageDataUrl(42).ok).toBe(false);
  });
});

describe("photoLimitCheck", () => {
  const now = 10_000_000;
  it("allows up to 4 per minute and 40 per day", () => {
    expect(photoLimitCheck([now - 1000, now - 2000, now - 3000], now).ok).toBe(true);
    expect(photoLimitCheck([now - 1000, now - 2000, now - 3000, now - 4000], now).ok).toBe(false);
    const day = Array.from({ length: 40 }, (_, i) => now - 120_000 - i * 1000);
    expect(photoLimitCheck(day, now).ok).toBe(false);
  });
});

describe("savePhotoItemsSchema", () => {
  const valid = {
    date: "2026-11-29",
    mealType: "lunch",
    items: [{ name: "Ryžiai", grams: 180, confidence: 0.6, foodId: null, per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: null } }],
  };
  it("accepts confirmed items", () => {
    expect(savePhotoItemsSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects empty lists and out-of-range values", () => {
    expect(savePhotoItemsSchema.safeParse({ ...valid, items: [] }).success).toBe(false);
    expect(savePhotoItemsSchema.safeParse({ ...valid, items: [{ ...valid.items[0], grams: 0 }] }).success).toBe(false);
    expect(savePhotoItemsSchema.safeParse({ ...valid, items: [{ ...valid.items[0], foodId: "x" }] }).success).toBe(false);
  });
});

describe("portion weights", () => {
  it("keeps label and user weights exactly (to 0.1 g)", () => {
    const a = sanitizeAnalysis(json([item({ grams: 10.3, grams_source: "label" }), item({ grams: 297, grams_source: "user" })]));
    expect(a.items.map((i) => [i.grams, i.gramsSource])).toEqual([
      [10.3, "label"],
      [297, "user"],
    ]);
  });
  it("rounds visual estimates only to 1 g for small portions, 5 g above 50 g", () => {
    expect(roundGrams(12.4, "estimate")).toBe(12);
    expect(roundGrams(182, "estimate")).toBe(180);
    expect(roundGrams(10.34, "count")).toBe(10.3);
  });
  it("treats a missing or unknown weight source as an estimate", () => {
    const a = sanitizeAnalysis(json([item({ grams: 23 }), item({ grams: 23, grams_source: "guess" })]));
    expect(a.items.map((i) => i.gramsSource)).toEqual(["estimate", "estimate"]);
  });
  it("tells the model to read package weights and to treat mixed dishes as one item", () => {
    expect(FOOD_PHOTO_TASK).toMatch(/etiketėje matosi svoris/);
    expect(FOOD_PHOTO_TASK).toMatch(/makaronai su faršu/);
    // The description also changes composition / nutrition values, not just grams.
    expect(FOOD_PHOTO_TASK).toMatch(/riebumas/);
    expect(FOOD_PHOTO_TASK).toContain("Perskaičiuok *_100g");
  });
});
