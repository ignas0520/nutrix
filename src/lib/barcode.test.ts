import { describe, expect, it } from "vitest";
import { cleanBarcode, isValidGtin, normalizeOffProduct } from "./barcode";

describe("GTIN validation", () => {
  it.each([
    ["3017624010701", true], // Nutella EAN-13
    ["4770000000002", false],
    ["96385074", true], // EAN-8
    ["036000291452", true], // UPC-A
    ["10012345678902", true], // GTIN-14
    ["301762401070", false], // 12 digits, wrong check
    ["123", false],
    ["30176240107a1", false],
  ])("%s → %s", (code, ok) => {
    expect(isValidGtin(code)).toBe(ok);
  });
  it("cleans typed input", () => {
    expect(cleanBarcode(" 3017 6240-10701 ")).toBe("3017624010701");
  });
});

// Trimmed real response shape from GET /api/v3/product/3017624010701
const nutella = {
  brands: "Ferrero, Nutella",
  code: "3017624010701",
  nutriments: {
    "energy-kcal_100g": 539,
    "energy-kj_100g": 2228,
    energy_100g: 2228,
    proteins_100g: 6.3,
    carbohydrates_100g: 57.5,
    fat_100g: 30.9,
    sugars_100g: 56.3,
    salt_100g: 0.1075,
  },
  nutrition_data_per: "100g",
  product_name: "Nutella",
  quantity: "400.0 g",
};

describe("Open Food Facts normalisation", () => {
  it("maps a complete product", () => {
    const p = normalizeOffProduct(nutella, "3017624010701");
    expect(p).toMatchObject({
      name: "Nutella",
      brand: "Ferrero",
      quantity: "400.0 g",
      complete: true,
      missing: [],
      warnings: [],
      per100: { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fiber: null, sugar: 56.3, salt: 0.11 },
    });
  });

  it("prefers the Lithuanian name", () => {
    expect(normalizeOffProduct({ ...nutella, product_name_lt: "Nutela LT" }, "x").name).toBe("Nutela LT");
  });

  it("derives kcal from kJ when kcal is missing", () => {
    const n = { ...nutella.nutriments, "energy-kcal_100g": undefined };
    expect(normalizeOffProduct({ ...nutella, nutriments: n }, "x").per100.kcal).toBe(533);
  });

  it("reports missing values instead of inventing them", () => {
    const p = normalizeOffProduct({ product_name: "Mystery", nutriments: { proteins_100g: 3 } }, "x");
    expect(p.complete).toBe(false);
    expect(p.missing).toEqual(["kcal", "carbs", "fat"]);
    expect(p.per100.kcal).toBeNull();
  });

  it("per-serving-only data is not treated as per 100 g", () => {
    const p = normalizeOffProduct({ ...nutella, nutrition_data_per: "serving" }, "x");
    expect(p.per100.kcal).toBeNull();
    expect(p.complete).toBe(false);
    expect(p.warnings[0]).toMatch(/porcijai/);
  });

  it("flags implausible data", () => {
    const bad = { ...nutella, nutriments: { ...nutella.nutriments, proteins_100g: 60, carbohydrates_100g: 57.5 } };
    expect(normalizeOffProduct(bad, "x").warnings[0]).toMatch(/klaidingi/);
  });

  it("handles string numbers and empty products", () => {
    const p = normalizeOffProduct({ product_name: "S", nutriments: { "energy-kcal_100g": "120", proteins_100g: "2.5", carbohydrates_100g: "20", fat_100g: "3" } }, "x");
    expect(p.per100).toMatchObject({ kcal: 120, protein: 2.5 });
    expect(normalizeOffProduct(undefined, "x").missing).toContain("name");
  });
});
