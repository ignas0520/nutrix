import { describe, expect, it } from "vitest";
import { BOTTOM_NAV, MORE_NAV, NAV_ITEMS, isActive } from "./nav-config";
import { isPublicPath } from "@/server/supabase/proxy-session";

describe("navigation", () => {
  it("has all nine sections", () => {
    expect(NAV_ITEMS).toHaveLength(9);
  });

  it("mobile bottom bar + Daugiau sheet together cover every section exactly once", () => {
    const hrefs = [...BOTTOM_NAV, ...MORE_NAV].map((i) => i.href).sort();
    expect(hrefs).toEqual(NAV_ITEMS.map((i) => i.href).sort());
    expect(BOTTOM_NAV).toHaveLength(4);
  });

  it("marks sub-pages active but not look-alike paths", () => {
    expect(isActive("/nutrition", "/nutrition")).toBe(true);
    expect(isActive("/nutrition/recipes/1", "/nutrition")).toBe(true);
    expect(isActive("/nutritionist", "/nutrition")).toBe(false);
  });

  it("app sections are not public", () => {
    for (const item of NAV_ITEMS) expect(isPublicPath(item.href)).toBe(false);
    expect(isPublicPath("/login")).toBe(true);
  });
});
