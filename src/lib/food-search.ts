/** Mirrors foods.search_text: lowercase, Lithuanian letters folded to ASCII. */
const FROM = "ĄČĘĖĮŠŲŪŽąčęėįšųūž";
const TO = "ACEEISUUZaceeisuuz";

export function normalizeSearch(input: string): string {
  let out = "";
  for (const ch of input) {
    const i = FROM.indexOf(ch);
    out += i >= 0 ? TO[i] : ch;
  }
  return out.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Escape LIKE wildcards so user input is matched literally. */
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Search tokens: every token must appear in the food's search text.
 * Max 5 tokens of 1–40 chars; commas/brackets dropped (PostgREST filter syntax).
 */
export function searchTokens(query: string): string[] {
  return normalizeSearch(query)
    .replace(/[(),.*"']/g, " ")
    .split(" ")
    .filter((t) => t.length > 0)
    .slice(0, 5)
    .map((t) => t.slice(0, 40));
}

/**
 * Lithuanian inflection endings (accent-folded), longest first. Stripping one lets
 * "kiausiniai" find "kiausinis", "varskes" find "varske", "vistiena" find "vistienos".
 */
const ENDINGS = ["iuose", "iems", "iams", "ose", "ais", "ams", "oms", "ems", "ies", "ius", "ios", "iai", "iu", "as", "is", "ys", "us", "os", "es", "ai", "ei", "ui", "a", "e", "i", "o", "u", "y"];
const MIN_STEM = 4;

/** Stem of one normalized token for substring matching; short words stay whole. */
export function searchStem(token: string): string {
  if (token.length < MIN_STEM + 1 || /\d/.test(token)) return token;
  for (const end of ENDINGS) {
    if (token.endsWith(end) && token.length - end.length >= MIN_STEM) return token.slice(0, -end.length);
  }
  return token;
}

/** Tokens as stems, ready for `ilike %stem%` on foods.search_text. */
export function searchStems(query: string): string[] {
  return [...new Set(searchTokens(query).map(searchStem))];
}

/**
 * Order search hits: own foods, then names starting with the first word, then
 * names containing the words as whole-word prefixes, then shorter names.
 */
export function rankFoods<T extends { name: string; brand: string | null; isOwn: boolean }>(items: T[], query: string): T[] {
  const stems = searchStems(query);
  const first = stems[0] ?? "";
  const score = (f: T) => {
    const name = normalizeSearch(f.name);
    const words = normalizeSearch(`${f.name} ${f.brand ?? ""}`).split(/[^a-z0-9%]+/);
    let s = 0;
    if (f.isOwn) s += 100;
    if (name.startsWith(first)) s += 40;
    s += 10 * stems.filter((st) => words.some((w) => w.startsWith(st))).length;
    return s;
  };
  return [...items].sort((a, b) => score(b) - score(a) || a.name.length - b.name.length || a.name.localeCompare(b.name, "lt"));
}

/** Where a food's values come from, for the list ("Open Food Facts", "USDA", …). */
export function foodSourceLabel(f: { source: string; sourceRef?: string | null; isOwn: boolean }): string | null {
  if (f.isOwn) return "Mano produktas";
  if (f.source === "off") return "Open Food Facts";
  if (f.sourceRef?.startsWith("usda-fdc:")) return "USDA FoodData Central";
  if (f.sourceRef === "manual-example") return "Pavyzdys, įvestas ranka";
  if (f.source === "ai") return "AI įvertis";
  return null;
}

export const PREPARATION_LABELS = {
  raw: "prieš gaminant",
  cooked: "po gaminimo",
  na: "",
} as const;

/** Display name for the diary snapshot, e.g. "Ryžiai, balti (po gaminimo)". */
export function foodDisplayName(name: string, preparation: keyof typeof PREPARATION_LABELS, brand?: string | null): string {
  const prep = PREPARATION_LABELS[preparation];
  const base = brand ? `${name} – ${brand}` : name;
  return prep ? `${base} (${prep})` : base;
}
