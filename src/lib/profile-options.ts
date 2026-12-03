/** Option lists for the profile/onboarding forms. Codes are stored; labels are Lithuanian. */

export const SEX_OPTIONS = [
  { value: "female", label: "Moteris" },
  { value: "male", label: "Vyras" },
  { value: "unspecified", label: "Nenoriu nurodyti" },
] as const;

/**
 * Everyday lifestyle WITHOUT planned workouts/sports — those are logged
 * separately, so the energy engine never counts them twice.
 */
export const ACTIVITY_LEVEL_OPTIONS = [
  { value: "sedentary", label: "Labai mažai judu", hint: "Daugiausia sėdžiu (mokykla, biuras), mažai vaikštau." },
  { value: "light", label: "Šiek tiek judu", hint: "Sėdimas darbas ar mokslai, bet kasdien šiek tiek vaikštau." },
  { value: "moderate", label: "Vidutiniškai judu", hint: "Daug vaikštau arba dažnai stoviu." },
  { value: "active", label: "Daug judu", hint: "Didelę dienos dalį praleidžiu ant kojų." },
  { value: "very_active", label: "Labai daug judu", hint: "Fizinis darbas, beveik visą dieną judu." },
] as const;

export const GOAL_OPTIONS = [
  { value: "eat_healthier", label: "Maitintis sveikiau" },
  { value: "build_muscle", label: "Auginti raumenis" },
  { value: "improve_fitness", label: "Gerinti fizinę formą" },
  { value: "performance", label: "Sportiniai rezultatai" },
  { value: "maintain_weight", label: "Išlaikyti svorį" },
  /** Hidden and rejected for under-18 users (see agePolicy). */
  { value: "lose_fat", label: "Sumažinti riebalų kiekį", adultOnly: true },
  { value: "recovery_sleep", label: "Geresnis miegas ir atsistatymas" },
  { value: "habits", label: "Susikurti pastovius įpročius" },
] as const;

export const DIET_OPTIONS = [
  { value: "vegetarian", label: "Vegetariška" },
  { value: "vegan", label: "Veganiška" },
  { value: "pescatarian", label: "Pesketariška" },
  { value: "lactose_free", label: "Be laktozės" },
  { value: "gluten_free", label: "Be glitimo" },
  { value: "halal", label: "Halal" },
  { value: "no_pork", label: "Be kiaulienos" },
] as const;

/** EU's 14 major allergens. Users can also add their own. */
export const ALLERGEN_OPTIONS = [
  { value: "gluten", label: "Glitimas" },
  { value: "milk", label: "Pienas" },
  { value: "eggs", label: "Kiaušiniai" },
  { value: "peanuts", label: "Žemės riešutai" },
  { value: "tree_nuts", label: "Riešutai" },
  { value: "soy", label: "Soja" },
  { value: "fish", label: "Žuvis" },
  { value: "crustaceans", label: "Vėžiagyviai" },
  { value: "molluscs", label: "Moliuskai" },
  { value: "sesame", label: "Sezamas" },
  { value: "celery", label: "Salierai" },
  { value: "mustard", label: "Garstyčios" },
  { value: "lupin", label: "Lubinai" },
  { value: "sulphites", label: "Sulfitai" },
] as const;

export type Sex = (typeof SEX_OPTIONS)[number]["value"];
export type ActivityLevel = (typeof ACTIVITY_LEVEL_OPTIONS)[number]["value"];
export type Goal = (typeof GOAL_OPTIONS)[number]["value"];
export type Diet = (typeof DIET_OPTIONS)[number]["value"];

export const values = <T extends readonly { value: string }[]>(opts: T) =>
  opts.map((o) => o.value) as unknown as [T[number]["value"], ...T[number]["value"][]];

/** Label for a stored code; custom allergy text is shown as written. */
export function optionLabel(opts: readonly { value: string; label: string }[], code: string): string {
  return opts.find((o) => o.value === code)?.label ?? code;
}
