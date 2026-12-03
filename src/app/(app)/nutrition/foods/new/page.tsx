import { FoodForm } from "@/components/nutrition/food-form";
import { safeNext } from "@/lib/validation/auth";
import { cleanBarcode } from "@/lib/barcode";

export const metadata = { title: "Naujas produktas" };

export default async function NewFoodPage({ searchParams }: PageProps<"/nutrition/foods/new">) {
  const sp = await searchParams;
  const returnTo = safeNext(sp.return, "/nutrition/foods");
  const barcode = typeof sp.barcode === "string" ? cleanBarcode(sp.barcode).replace(/\D/g, "").slice(0, 14) : "";
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Naujas produktas</h2>
      <FoodForm returnTo={returnTo} initial={barcode ? { barcode } : undefined} />
    </div>
  );
}
