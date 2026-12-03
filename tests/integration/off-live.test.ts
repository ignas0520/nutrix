import { describe, expect, it } from "vitest";
import { fetchOffProduct } from "@/server/food/off";

/**
 * Hits the real Open Food Facts API. Opt-in so CI never depends on a
 * third-party service:  RUN_NETWORK_TESTS=1 npx vitest run tests/integration/off-live.test.ts
 */
describe.skipIf(!process.env.RUN_NETWORK_TESTS)("Open Food Facts (live)", () => {
  it("finds a known product with per-100 g values", async () => {
    const r = await fetchOffProduct("3017624010701");
    expect(r.status).toBe("found");
    if (r.status === "found") {
      expect(r.product.name.toLowerCase()).toContain("nutella");
      expect(r.product.complete).toBe(true);
      expect(r.product.per100.kcal).toBeGreaterThan(400);
    }
  }, 20_000);

  it("reports an unknown code as not_found", async () => {
    expect((await fetchOffProduct("4770000000002")).status).toBe("not_found");
  }, 20_000);
});
