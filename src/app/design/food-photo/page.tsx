import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { FoodPhoto } from "@/components/nutrition/food-photo";
import { toVilniusDate } from "@/lib/date";

export const metadata = { title: "Nuotraukos peržiūra" };

/**
 * Dev-only layout check with SAMPLE data, no AI call.
 * ?state=review (sample result) · ?state=off (AI not configured) · default: capture step.
 */
export default async function FoodPhotoPreview({ searchParams }: PageProps<"/design/food-photo">) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const sample = {
    status: "success" as const,
    isFood: true,
    note: "Padažas po mėsa gali būti nematomas.",
    items: [
      {
        name: "Bounty batonėlis (mini)",
        searchTerm: "bounty",
        grams: 10.3,
        gramsSource: "label" as const,
        per100: { kcal: 487, protein: 3.7, carbs: 58.9, fat: 25.7, fiber: null },
        confidence: "high" as const,
        note: "",
        matches: [],
      },
      {
        name: "Kepta vištienos krūtinėlė",
        searchTerm: "vištienos krūtinėlė",
        grams: 150,
        gramsSource: "estimate" as const,
        per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0 },
        confidence: "high" as const,
        note: "",
        matches: [{ id: "00000000-0000-4000-8000-000000000001", label: "Vištienos krūtinėlė, kepta", per100: { kcal: 172, protein: 30.5, carbs: 0, fat: 5.2, fiber: 0 } }],
      },
      {
        name: "Virti ryžiai",
        searchTerm: "ryžiai",
        grams: 180,
        gramsSource: "estimate" as const,
        per100: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
        confidence: "medium" as const,
        note: "Porcija iš dalies uždengta.",
        matches: [],
      },
      {
        name: "Agurkų ir pomidorų salotos su aliejumi, labai ilgas pavadinimas patikrinti",
        searchTerm: "salotos",
        grams: 90,
        gramsSource: "estimate" as const,
        per100: { kcal: 80, protein: 1, carbs: 4, fat: 6.5, fiber: 1.2 },
        confidence: "low" as const,
        note: "Aliejaus kiekis nežinomas.",
        matches: [],
      },
    ],
  };
  return (
    <AppShell>
      <FoodPhoto
        date={toVilniusDate()}
        initialMeal="lunch"
        aiConfigured={sp.state !== "off"}
        preview={sp.state === "review" ? sample : undefined}
      />
    </AppShell>
  );
}
