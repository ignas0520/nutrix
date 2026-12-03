import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { ScannerView } from "@/components/scanner/scanner-view";
import { normalizeOffProduct } from "@/lib/barcode";
import { toVilniusDate } from "@/lib/date";
import type { LookupResult } from "@/server/actions/scanner";

export const metadata = { title: "Skenerio peržiūra" };

const nutella = {
  brands: "Ferrero",
  product_name: "Nutella",
  quantity: "400 g",
  nutrition_data_per: "100g",
  nutriments: { "energy-kcal_100g": 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9, sugars_100g: 56.3, salt_100g: 0.1 },
};

/** Dev-only: each scanner result screen with SAMPLE data (?state=found|incomplete|local|not_found|error|invalid). Saving needs a session. */
export default async function ScannerPreview({ searchParams }: PageProps<"/design/scanner">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state } = await searchParams;
  const results: Record<string, LookupResult> = {
    found: { status: "found", product: normalizeOffProduct(nutella, "3017624010701") },
    incomplete: { status: "found", product: normalizeOffProduct({ product_name: "Kefyras 2,5 %", brands: "Rokiškio", nutriments: { proteins_100g: 3 } }, "4770000000002") },
    not_found: { status: "not_found", barcode: "4771234567897" },
    error: { status: "error", message: "Open Food Facts neatsako. Bandykite dar kartą.", barcode: "3017624010701" },
    invalid: { status: "invalid", message: "Kodas neatitinka brūkšninio kodo formato (8, 12, 13 ar 14 skaitmenų). Patikrinkite skaitmenis." },
    local: {
      status: "local",
      food: {
        id: "00000000-0000-4000-8000-000000000009",
        name: "Liesa varškė",
        brand: "Protein",
        barcode: "4779027473895",
        preparation: "na",
        per100: { kcal: 114, protein: 20.2, carbs: 5.4, fat: 0.5, fiber: null },
        source: "off",
        isOwn: false,
        isEstimate: false,
        lastGrams: 180,
      },
    },
  };
  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Skeneris" />
        <ScannerView today={toVilniusDate()} defaultMeal="snack" recentScans={[]} initialResult={typeof state === "string" ? (results[state] ?? null) : null} />
      </div>
    </AppShell>
  );
}
