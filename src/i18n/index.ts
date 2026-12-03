import { lt } from "./lt";

/** Same shape as `lt`, but any string values — what another locale must provide. */
type Shape<T> = { readonly [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
export type Dictionary = Shape<typeof lt>;

export const LOCALES = ["lt"] as const; // add "en" with an en.ts satisfying Dictionary
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "lt";

const dictionaries: Record<Locale, Dictionary> = { lt };

/** "nav.dashboard" | "common.save" | ... — every leaf key path. */
type Paths<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];
export type TKey = Paths<typeof lt>;

export type TFunction = (key: TKey, vars?: Record<string, string | number>) => string;

export function lookup(dict: Dictionary, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string" ? node : undefined;
}

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

export function getT(locale: Locale = DEFAULT_LOCALE): TFunction {
  const dict = dictionaries[locale];
  return (key, vars) => interpolate(lookup(dict, key) ?? key, vars);
}

/** Default translator. Swap for a locale-aware one once user locale is stored. */
export const t = getT();

/** Lithuanian number formatting: 12 000, 1,5 */
export function formatNumber(value: number, opts?: Intl.NumberFormatOptions, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(locale === "lt" ? "lt-LT" : locale, opts).format(value);
}
