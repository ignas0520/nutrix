import { describe, expect, it } from "vitest";
import { defaultGrams, parsePackageGrams, portionOptions } from "./portions";

describe("parsePackageGrams", () => {
  it("reads common label formats", () => {
    expect(parsePackageGrams("400 g")).toBe(400);
    expect(parsePackageGrams("400g")).toBe(400);
    expect(parsePackageGrams("0,5 kg")).toBe(500);
    expect(parsePackageGrams("1 kg")).toBe(1000);
    expect(parsePackageGrams("2 x 125 g")).toBe(250);
    expect(parsePackageGrams("Neto 180 g")).toBe(180);
  });
  it("does not guess grams from volumes or junk", () => {
    expect(parsePackageGrams("500 ml")).toBeNull();
    expect(parsePackageGrams("1 l")).toBeNull();
    expect(parsePackageGrams("big pack")).toBeNull();
    expect(parsePackageGrams(null)).toBeNull();
    expect(parsePackageGrams("25 kg")).toBeNull(); // over 5 kg: not a single serving
  });
});

describe("portionOptions", () => {
  it("puts the user's last portion first, then the package, then round amounts", () => {
    const o = portionOptions({ lastGrams: 180, packageGrams: 400 });
    expect(o.slice(0, 2).map((x) => x.kind)).toEqual(["last", "package"]);
    expect(o[0]!.label).toBe("Kaip praeitą kartą · 180 g");
    expect(o.map((x) => x.grams)).toEqual([180, 400, 50, 100, 150, 200, 300]);
  });
  it("skips duplicates", () => {
    expect(portionOptions({ lastGrams: 100 }).map((x) => x.grams)).toEqual([100, 50, 150, 200, 300]);
  });
  it("defaults to the last portion, else 100 g", () => {
    expect(defaultGrams(150)).toBe("150");
    expect(defaultGrams(42.5)).toBe("42,5");
    expect(defaultGrams(null)).toBe("100");
  });
});
