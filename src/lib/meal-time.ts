import type { MealType } from "@/lib/validation/nutrition";

/** Default meal by Vilnius time of day when none is given. */
export function mealForNow(now: Date = new Date()): MealType {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Vilnius" }).format(now));
  if (h < 11) return "breakfast";
  if (h < 16) return "lunch";
  if (h < 21) return "dinner";
  return "snack";
}
