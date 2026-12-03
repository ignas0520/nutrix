import { describe, expect, it } from "vitest";
import { formatNumber, interpolate, t } from "./index";

describe("i18n", () => {
  it("looks up Lithuanian strings", () => {
    expect(t("nav.dashboard")).toBe("Pradžia");
    expect(t("nutrients.protein")).toBe("Baltymai");
  });

  it("interpolates variables and leaves unknown ones", () => {
    expect(t("stage.title", { section: "Mityba" })).toBe("Mityba — kuriama");
    expect(interpolate("{a} {b}", { a: 1 })).toBe("1 {b}");
  });

  it("formats numbers the Lithuanian way", () => {
    // lt-LT groups with a (narrow) no-break space and uses a decimal comma
    expect(formatNumber(12000).replace(/\s/g, " ")).toBe("12 000");
    expect(formatNumber(1.5)).toBe("1,5");
  });
});
