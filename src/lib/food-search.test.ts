import { describe, expect, it } from "vitest";
import { escapeLike, foodDisplayName, foodSourceLabel, normalizeSearch, rankFoods, searchStem, searchStems, searchTokens } from "./food-search";
import { foodSchema, foodWarnings, isAllowedDiaryDate, recipeSchema, restoreItemSchema } from "./validation/nutrition";
import { nutrientsForGrams } from "./calc/nutrition";
import { recipeDiaryEntry, recipeNutrition } from "./calc/recipe";

describe("food search", () => {
  it("folds Lithuanian letters and case like the DB column", () => {
    expect(normalizeSearch("  Vištienos   KRŪTINĖLĖ ")).toBe("vistienos krutinele");
    expect(normalizeSearch("Ąžuolas Ėglė ŠŪŽ")).toBe("azuolas egle suz");
  });
  it("splits tokens and strips PostgREST-special characters", () => {
    expect(searchTokens("ryžiai, (virti)")).toEqual(["ryziai", "virti"]);
    expect(searchTokens("a b c d e f g")).toHaveLength(5);
  });
  it("stems Lithuanian inflections so different forms find each other", () => {
    const s = (w: string) => searchStem(normalizeSearch(w));
    expect("kiausinis").toContain(s("kiaušiniai"));
    expect("varske").toContain(s("varškės"));
    expect("vistienos krutinele").toContain(s("vištiena"));
    expect("ryziai, balti").toContain(s("ryžiai"));
    expect("bulves").toContain(s("bulvės"));
    expect("avizin dribsniai").toContain(s("avižų"));
    expect("pusriebe varske").toContain(s("pusriebė"));
    // short words and numbers stay whole
    expect(s("pienas")).toBe("pien");
    expect(s("9%")).toBe("9%");
    expect(s("sūris")).toBe("suris");
  });
  it("ranks own foods, then names starting with the query, then shorter names", () => {
    const f = (name: string, isOwn = false) => ({ name, brand: null, isOwn });
    const ranked = rankFoods([f("Saldainiai su varške"), f("Varškė 9 %"), f("Liesa varškė"), f("Mano varškė", true)], "varškė");
    expect(ranked.map((x) => x.name)).toEqual(["Mano varškė", "Varškė 9 %", "Liesa varškė", "Saldainiai su varške"]);
  });
  it("names where values come from", () => {
    expect(foodSourceLabel({ source: "off", sourceRef: "4770", isOwn: false })).toBe("Open Food Facts");
    expect(foodSourceLabel({ source: "seed", sourceRef: "usda-fdc:1", isOwn: false })).toBe("USDA FoodData Central");
    expect(foodSourceLabel({ source: "seed", sourceRef: "manual-example", isOwn: false })).toBe("Pavyzdys, įvestas ranka");
    expect(foodSourceLabel({ source: "manual", sourceRef: null, isOwn: true })).toBe("Mano produktas");
  });
  it("escapes LIKE wildcards", () => {
    expect(escapeLike("50%_off\\")).toBe(String.raw`50\%\_off\\`);
  });
  it("labels raw vs cooked in the diary name", () => {
    expect(foodDisplayName("Ryžiai", "cooked")).toBe("Ryžiai (po gaminimo)");
    expect(foodDisplayName("Varškė", "na", "Dvaro")).toBe("Varškė – Dvaro");
  });
});

describe("diary undo", () => {
  const item = {
    mealId: "3f0c2a8e-1b2c-4d5e-8f90-123456789abc",
    foodId: null,
    recipeId: null,
    grams: 150,
    name: "Ryžiai, balti (po gaminimo)",
    per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3, fiber: null },
    isEstimate: false,
    aiConfidence: null,
    createdAt: "2026-12-01T08:00:00.000Z",
  };
  it("accepts a just-deleted item for restore", () => {
    expect(restoreItemSchema.safeParse(item).success).toBe(true);
  });
  it("rejects tampered values", () => {
    expect(restoreItemSchema.safeParse({ ...item, grams: 0 }).success).toBe(false);
    expect(restoreItemSchema.safeParse({ ...item, per100: { ...item.per100, kcal: 5000 } }).success).toBe(false);
    expect(restoreItemSchema.safeParse({ ...item, mealId: "x" }).success).toBe(false);
  });
});

describe("manual food validation", () => {
  const ok = { name: "Sūris", kcal: "350", protein: "25", carbs: "1,5", fat: "27", fiber: "" };
  it("parses decimals and optional fields", () => {
    expect(foodSchema.parse(ok)).toMatchObject({ kcal: 350, carbs: 1.5, fiber: undefined, brand: null, preparation: "na" });
  });
  it("blocks macros over 100 g", () => {
    expect(foodSchema.safeParse({ ...ok, protein: "60", carbs: "50" }).success).toBe(false);
  });
  it("warns, without blocking, when kcal does not match macros", () => {
    expect(foodWarnings(foodSchema.parse(ok))).toEqual([]);
    expect(foodWarnings(foodSchema.parse({ ...ok, kcal: "90" }))).toHaveLength(1);
  });
});

describe("diary dates", () => {
  it("allows past days and today, not the future", () => {
    expect(isAllowedDiaryDate("2026-11-29", "2026-11-29")).toBe(true);
    expect(isAllowedDiaryDate("2026-11-30", "2026-11-29")).toBe(false);
    expect(isAllowedDiaryDate("bad", "2026-11-29")).toBe(false);
  });
});

describe("recipe → diary entry", () => {
  const pasta = { kcal: 371, protein: 13, carbs: 75, fat: 1.5, fiber: 3.2 };
  const beef = { kcal: 215, protein: 18.6, carbs: 0, fat: 15, fiber: 0 };
  const items = [
    { per100: pasta, grams: 400 },
    { per100: beef, grams: 500 },
  ];

  it("with cooked weight: grams are a share of the cooked dish", () => {
    const n = recipeNutrition(items, 4, 1600);
    const e = recipeDiaryEntry(n, 1);
    expect(Math.round(e.grams)).toBe(400);
    expect(Math.round(nutrientsForGrams({ ...e.per100, fiber: e.per100.fiber }, e.grams).kcal)).toBe(Math.round(n.perServing.kcal));
  });

  it("without cooked weight: falls back to raw weight, same nutrients per serving", () => {
    const n = recipeNutrition(items, 4);
    const e = recipeDiaryEntry(n, 1.5);
    expect(Math.round(e.grams)).toBe(Math.round((900 / 4) * 1.5));
    expect(Math.round(nutrientsForGrams({ ...e.per100, fiber: e.per100.fiber }, e.grams).kcal)).toBe(Math.round(n.perServing.kcal * 1.5));
  });

  it("zero-calorie dish still gets a valid weight", () => {
    const water = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
    const e = recipeDiaryEntry(recipeNutrition([{ per100: water, grams: 500 }], 2, 480), 1);
    expect(e.grams).toBe(240);
  });

  it("recipe schema requires ingredients", () => {
    expect(recipeSchema.safeParse({ name: "X", servings: "2", items: [] }).success).toBe(false);
  });
});

describe("fruit and vegetable names are found by common Lithuanian forms", () => {
  const cases: Array<[string, string]> = [
    ["braškių", "Braškės"],
    ["braške", "Braškės"],
    ["morka", "Morkos"],
    ["kriaušių", "Kriaušė"],
    ["mėlynės", "Mėlynės"],
    ["kopūstų", "Kopūstai, baltieji"],
    ["agurkas", "Agurkai (su žievele)"],
    ["svogūno", "Svogūnai"],
    ["špinatų", "Špinatai"],
    ["paprikos", "Paprika, raudona"],
  ];
  it.each(cases)("%s → %s", (query, name) => {
    const text = normalizeSearch(name);
    expect(searchStems(query).every((s) => text.includes(s))).toBe(true);
  });
});
