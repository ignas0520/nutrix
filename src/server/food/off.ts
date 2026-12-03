import "server-only";
import { normalizeOffProduct, type ScannedProduct } from "@/lib/barcode";

const BASE = "https://world.openfoodfacts.org/api/v3/product";
const FIELDS = [
  "code",
  "product_name",
  "product_name_lt",
  "product_name_en",
  "generic_name",
  "brands",
  "quantity",
  "nutrition_data_per",
  "nutriments",
].join(",");

/** OFF asks API clients to identify themselves. No user data is sent. */
function userAgent(): string {
  return process.env.OFF_USER_AGENT?.trim() || "NUTRIX/0.1 (personal nutrition app)";
}

export type OffResult =
  | { status: "found"; product: ScannedProduct }
  | { status: "not_found" }
  | { status: "error"; message: string };

/**
 * Look up a barcode in Open Food Facts (API v3). Data is ODbL-licensed;
 * the UI shows attribution wherever it is displayed.
 */
export async function fetchOffProduct(barcode: string): Promise<OffResult> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/${encodeURIComponent(barcode)}?fields=${FIELDS}`, {
      headers: { "User-Agent": userAgent(), Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 60 * 60 * 24 }, // product data rarely changes; be gentle with OFF
    });
  } catch (e) {
    const timeout = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return { status: "error", message: timeout ? "Open Food Facts neatsako. Bandykite dar kartą." : "Nepavyko susisiekti su Open Food Facts." };
  }

  if (res.status === 404) return { status: "not_found" };
  if (res.status === 429) return { status: "error", message: "Per daug užklausų į Open Food Facts. Palaukite minutę." };
  if (!res.ok) return { status: "error", message: `Open Food Facts klaida (${res.status}). Bandykite vėliau.` };

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { status: "error", message: "Open Food Facts grąžino netinkamą atsakymą." };
  }
  const b = body as { status?: string; result?: { id?: string }; product?: unknown };
  if (b.result?.id === "product_not_found" || !b.product) return { status: "not_found" };
  try {
    return { status: "found", product: normalizeOffProduct(b.product, barcode) };
  } catch {
    return { status: "error", message: "Nepavyko perskaityti produkto duomenų." };
  }
}
