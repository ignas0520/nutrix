// Builds the shared food library migration from real sources (no invented values):
//  - USDA FoodData Central (SR Legacy, public domain) for generic foods, raw and cooked separately;
//  - Open Food Facts (ODbL) for Lithuanian packaged products with barcodes.
// Usage: [USDA_API_KEY=...] [FOOD_SET=produce] node scripts/build-food-seed.mjs <out.sql> [cache_dir]
//   FOOD_SET=produce → only the fruit & vegetable list (PRODUCE), no old-seed updates, no Open Food Facts.
// Network: api.nal.usda.gov, search.openfoodfacts.org. Review the printed report before committing.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const OUT = process.argv[2];
const USDA_KEY = process.env.USDA_API_KEY || "DEMO_KEY";
/** Optional directory for cached API responses (keeps re-runs within USDA's rate limit). */
const CACHE = process.argv[3] || null;
const UA = "NUTRIX/0.1 (food library build script)";
if (!OUT) throw new Error("usage: node scripts/build-food-seed.mjs <out.sql> [cache_dir]");

/** Generic foods: Lithuanian name, preparation, exact USDA SR Legacy description. */
const USDA = [
  ["Ryžiai, balti", "raw", "Rice, white, long-grain, regular, raw, unenriched"],
  ["Ryžiai, balti", "cooked", "Rice, white, long-grain, regular, unenriched, cooked without salt"],
  ["Makaronai (kvietiniai)", "raw", "Pasta, dry, unenriched"],
  ["Makaronai (kvietiniai)", "cooked", "Pasta, cooked, unenriched, without added salt"],
  ["Grikiai", "raw", "Buckwheat groats, roasted, dry"],
  ["Grikiai", "cooked", "Buckwheat groats, roasted, cooked"],
  ["Avižiniai dribsniai", "raw", "Cereals, oats, regular and quick, not fortified, dry"],
  ["Vištienos krūtinėlė", "raw", "Chicken, broilers or fryers, breast, meat only, raw"],
  ["Vištienos krūtinėlė", "cooked", "Chicken, broilers or fryers, breast, meat only, cooked, roasted"],
  ["Vištienos šlaunelės mėsa", "raw", "Chicken, broilers or fryers, dark meat, thigh, meat only, raw"],
  ["Jautienos faršas 15 %", "raw", "Beef, ground, 85% lean meat / 15% fat, raw"],
  ["Lašiša, atlantinė (ūkinė)", "raw", "Fish, salmon, Atlantic, farmed, raw"],
  ["Kiaušinis", "raw", "Egg, whole, raw, fresh"],
  ["Kiaušinis, virtas", "cooked", "Egg, whole, cooked, hard-boiled"],
  ["Bananas", "raw", "Bananas, raw"],
  ["Obuolys (su žievele)", "raw", "Apples, raw, with skin"],
  ["Brokoliai", "raw", "Broccoli, raw"],
  ["Bulvės", "raw", "Potatoes, flesh and skin, raw"],
  ["Bulvės, virtos (be lupenos)", "cooked", "Potatoes, boiled, cooked without skin, flesh, without salt"],
  ["Alyvuogių aliejus", "na", "Oil, olive, salad or cooking"],
  ["Graikiškas jogurtas, natūralus, mažo riebumo", "na", "Yogurt, Greek, plain, lowfat"],
  ["Jogurtas, natūralus, nenugriebto pieno", "na", "Yogurt, plain, whole milk"],
  ["Pienas 2 %", "na", "Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D"],
  ["Ruginė duona (bendrinė)", "na", "Bread, rye"],
];

/** Fruits, berries and vegetables (USDA SR Legacy, exact descriptions). Lithuanian names, plural where usual. */
const PRODUCE = [
  // ── Vaisiai ──
  ["Kriaušė", "raw", "Pears, raw"],
  ["Apelsinas", "raw", "Oranges, raw, all commercial varieties"],
  ["Mandarinas", "raw", "Tangerines, (mandarin oranges), raw"],
  ["Greipfrutas (rausvas)", "raw", "Grapefruit, raw, pink and red, all areas"],
  ["Citrina (be žievelės)", "raw", "Lemons, raw, without peel"],
  ["Kivis", "raw", "Kiwifruit, green, raw"],
  ["Vynuogės", "raw", "Grapes, red or green (European type, such as Thompson seedless), raw"],
  ["Slyva", "raw", "Plums, raw"],
  ["Persikas", "raw", "Peaches, yellow, raw"],
  ["Nektarinas", "raw", "Nectarines, raw"],
  ["Abrikosas", "raw", "Apricots, raw"],
  ["Ananasas", "raw", "Pineapple, raw, all varieties"],
  ["Mangas", "raw", "Mangos, raw"],
  ["Arbūzas", "raw", "Watermelon, raw"],
  ["Melionas (kantalupa)", "raw", "Melons, cantaloupe, raw"],
  ["Avokadas", "raw", "Avocados, raw, all commercial varieties"],
  ["Granatas", "raw", "Pomegranates, raw"],
  ["Trešnės", "raw", "Cherries, sweet, raw"],
  ["Vyšnios", "raw", "Cherries, sour, red, raw"],
  // ── Uogos ──
  ["Braškės", "raw", "Strawberries, raw"],
  ["Mėlynės", "raw", "Blueberries, raw"],
  ["Avietės", "raw", "Raspberries, raw"],
  ["Gervuogės", "raw", "Blackberries, raw"],
  ["Juodieji serbentai", "raw", "Currants, european black, raw"],
  ["Raudonieji serbentai", "raw", "Currants, red and white, raw"],
  ["Spanguolės", "raw", "Cranberries, raw"],
  ["Agrastai", "raw", "Gooseberries, raw"],
  // ── Džiovinti vaisiai ──
  ["Razinos", "na", "Raisins, seedless"],
  ["Datulės (Medjool)", "na", "Dates, medjool"],
  ["Džiovintos slyvos", "na", "Plums, dried (prunes), uncooked"],
  ["Džiovintos figos", "na", "Figs, dried, uncooked"],
  ["Džiovinti abrikosai", "na", "Apricots, dried, sulfured, uncooked"],
  // ── Daržovės ──
  ["Morkos", "raw", "Carrots, raw"],
  ["Morkos", "cooked", "Carrots, cooked, boiled, drained, without salt"],
  ["Pomidorai", "raw", "Tomatoes, red, ripe, raw, year round average"],
  ["Agurkai (su žievele)", "raw", "Cucumber, with peel, raw"],
  ["Paprika, raudona", "raw", "Peppers, sweet, red, raw"],
  ["Paprika, žalia", "raw", "Peppers, sweet, green, raw"],
  ["Svogūnai", "raw", "Onions, raw"],
  ["Česnakai", "raw", "Garlic, raw"],
  ["Kopūstai, baltieji", "raw", "Cabbage, raw"],
  ["Kopūstai, raudonieji", "raw", "Cabbage, red, raw"],
  ["Rauginti kopūstai", "na", "Sauerkraut, canned, solids and liquids"],
  ["Žiediniai kopūstai", "raw", "Cauliflower, raw"],
  ["Brokoliai", "cooked", "Broccoli, cooked, boiled, drained, without salt"],
  ["Briuselio kopūstai", "raw", "Brussels sprouts, raw"],
  ["Lapiniai kopūstai (kale)", "raw", "Kale, raw"],
  ["Špinatai", "raw", "Spinach, raw"],
  ["Salotos, ledinės", "raw", "Lettuce, iceberg (includes crisphead types), raw"],
  ["Salotos, romaninės", "raw", "Lettuce, cos or romaine, raw"],
  ["Burokėliai", "raw", "Beets, raw"],
  ["Burokėliai", "cooked", "Beets, cooked, boiled, drained"],
  ["Cukinijos", "raw", "Squash, summer, zucchini, includes skin, raw"],
  ["Moliūgas", "raw", "Pumpkin, raw"],
  ["Baklažanai", "raw", "Eggplant, raw"],
  ["Pievagrybiai (šampinjonai)", "raw", "Mushrooms, white, raw"],
  ["Žirneliai, žali", "raw", "Peas, green, raw"],
  ["Kukurūzai, saldieji", "raw", "Corn, sweet, yellow, raw"],
  ["Šparaginės pupelės", "raw", "Beans, snap, green, raw"],
  ["Salierų stiebai", "raw", "Celery, raw"],
  ["Ridikėliai", "raw", "Radishes, raw"],
  ["Batatai", "raw", "Sweet potato, raw, unprepared"],
  ["Smidrai", "raw", "Asparagus, raw"],
  ["Porai", "raw", "Leeks, (bulb and lower leaf-portion), raw"],
  ["Petražolės", "raw", "Parsley, fresh"],
  ["Krapai", "raw", "Dill weed, fresh"],
  ["Marinuoti agurkai", "na", "Pickles, cucumber, dill or kosher dill"],
];

const PRODUCE_ONLY = process.env.FOOD_SET === "produce";
/** Foods this run builds: the produce list alone, or everything. */
const LIST = PRODUCE_ONLY ? PRODUCE : [...USDA, ...PRODUCE];

/** Old shared seed rows (name, preparation) → new USDA row, or null = keep as a marked manual example. */
const OLD_SEED = [
  ["Ryžiai, balti", "raw", "Ryžiai, balti|raw"],
  ["Ryžiai, balti", "cooked", "Ryžiai, balti|cooked"],
  ["Makaronai (kvietiniai)", "raw", "Makaronai (kvietiniai)|raw"],
  ["Makaronai (kvietiniai)", "cooked", "Makaronai (kvietiniai)|cooked"],
  ["Avižiniai dribsniai", "raw", "Avižiniai dribsniai|raw"],
  ["Vištienos krūtinėlė", "raw", "Vištienos krūtinėlė|raw"],
  ["Vištienos krūtinėlė", "cooked", "Vištienos krūtinėlė|cooked"],
  ["Jautienos faršas 15 %", "raw", "Jautienos faršas 15 %|raw"],
  ["Kiaušinis", "raw", "Kiaušinis|raw"],
  ["Graikiškas jogurtas 2 %", "na", "Graikiškas jogurtas, natūralus, mažo riebumo|na"],
  ["Bananas", "raw", "Bananas|raw"],
  ["Obuolys", "raw", "Obuolys (su žievele)|raw"],
  ["Brokoliai", "raw", "Brokoliai|raw"],
  ["Bulvės", "raw", "Bulvės|raw"],
  ["Bulvės, virtos", "cooked", "Bulvės, virtos (be lupenos)|cooked"],
  ["Ruginė duona", "na", "Ruginė duona (bendrinė)|na"],
  ["Alyvuogių aliejus", "na", "Alyvuogių aliejus|na"],
  ["Varškė 9 %", "na", null],
];

/**
 * Lithuanian packaged products from Open Food Facts:
 * [search query, product name must match (accent-folded), must not match, max products].
 */
const OFF = [
  ["varškė", /\bliesa|\bliesos/, /desert|glaist|sūrel|surel/, 3],
  ["varškė", /pusrieb/, /desert|glaist|sūrel|surel/, 3],
  ["varškė", /\briebi|9 ?%/, /pusrieb|desert|glaist|sūrel|surel/, 3],
  ["spurgos", /spurg/, null, 3],
  ["spurga", /spurg/, null, 3],
  ["duona", /duona/, null, 4],
  ["batonas", /baton/, null, 2],
  ["avižiniai dribsniai", /avizin/, null, 2],
  ["jogurtas", /jogurt/, /desert|glaist/, 3],
  ["kefyras", /kefyr/, null, 2],
];

const fold = (s) =>
  s
    .toLowerCase()
    .replace(/[ąčęėįšųūž]/g, (c) => ({ ą: "a", č: "c", ę: "e", ė: "e", į: "i", š: "s", ų: "u", ū: "u", ž: "z" })[c]);

/** Energy must agree with the macros (Atwater 4/4/9, fibre 2) – catches mistyped labels. */
function energyConsistent(f) {
  const est = 4 * f.protein + 4 * f.carbs + 9 * f.fat + 2 * (f.fiber ?? 0);
  return Math.abs(est - f.kcal) <= Math.max(25, f.kcal * 0.2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const q = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined || Number.isNaN(v) ? "null" : String(v));

function plausible(f) {
  const ok = (x, hi) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= hi;
  return ok(f.kcal, 950) && ok(f.protein, 100) && ok(f.carbs, 100) && ok(f.fat, 100) && f.protein + f.carbs + f.fat <= 100.5 && (f.fiber === null || ok(f.fiber, 100));
}

/**
 * USDA's DEMO_KEY allows ~10 requests/hour, so foods are fetched in a few OR-grouped
 * searches (200 results each) and cached on disk; matching is by exact description
 * (or the description followed by a USDA parenthetical note).
 */
const usdaPool = [];
const terms = (d) => `(${d.replace(/[^A-Za-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim()})`;

/** One OR-grouped search, cached by its query text. */
async function usdaSearch(descriptions) {
  const query = descriptions.map(terms).join(" OR ");
  const key = createHash("sha1").update(query).digest("hex").slice(0, 12);
  const cacheFile = CACHE ? `${CACHE}/usda_${key}.json` : null;
  if (cacheFile && existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8")).foods ?? [];
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${USDA_KEY}&dataType=${encodeURIComponent("SR Legacy")}&pageSize=200&query=${encodeURIComponent(query)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`USDA ${res.status}`);
  const data = await res.json();
  if (cacheFile) writeFileSync(cacheFile, JSON.stringify(data));
  await sleep(500);
  return data.foods ?? [];
}

const findIn = (pool, description) => {
  const d = description.toLowerCase();
  return pool.find((f) => f.description.toLowerCase() === d) ?? pool.find((f) => f.description.toLowerCase().startsWith(`${d} (`));
};

async function loadUsdaPool() {
  const all = LIST.map(([, , d]) => d);
  // Reuse every cached USDA response first (earlier runs), then fetch only what is missing.
  if (CACHE) {
    for (const f of readdirSync(CACHE).filter((x) => x.startsWith("usda_") && x.endsWith(".json"))) {
      usdaPool.push(...(JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8")).foods ?? []));
    }
  }
  if (all.every((d) => findIn(usdaPool, d))) return;
  const safe = async (ds) => {
    try {
      usdaPool.push(...(await usdaSearch(ds)));
    } catch (e) {
      // Rate limit or outage: those foods are reported as skipped, nothing is guessed.
      report.skipped.push(`USDA request failed (${e.message}); retry later with the same cache dir`);
    }
  };
  // Only the still-missing foods, in OR-groups of 8 (a 200-result page can miss some).
  const missing = all.filter((d) => !findIn(usdaPool, d));
  for (let i = 0; i < missing.length; i += 8) await safe(missing.slice(i, i + 8));
}

async function usdaFood(description) {
  const hit = findIn(usdaPool, description);
  if (!hit) return { error: "no exact match in USDA results" };
  const get = (num) => hit.foodNutrients.find((x) => x.nutrientNumber === num)?.value ?? null;
  const sodiumMg = get("307");
  return {
    fdcId: hit.fdcId,
    description: hit.description,
    kcal: get("208"),
    protein: get("203"),
    carbs: get("205"),
    fat: get("204"),
    fiber: get("291"),
    sugar: get("269"),
    salt: sodiumMg === null ? null : r2((sodiumMg * 2.5) / 1000),
  };
}

const cleanBrand = (b) => (Array.isArray(b) ? b : b ? [b] : []).map((x) => String(x).replace(/^xx:/, "").replace(/-/g, " ").trim()).filter(Boolean).map((x) => x.replace(/(^|\s)\S/g, (c) => c.toUpperCase()))[0] ?? null;
const sentence = (s) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s);

async function offSearch(query, nameRe, excludeRe, max, taken) {
  // The search index has no country filter, so results are kept only when the product is
  // tagged as sold in Lithuania or carries a Lithuanian GS1 barcode prefix (477).
  const cacheFile = CACHE ? `${CACHE}/off_${createHash("sha1").update(query).digest("hex").slice(0, 12)}.json` : null;
  let data;
  if (cacheFile && existsSync(cacheFile)) data = JSON.parse(readFileSync(cacheFile, "utf8"));
  else {
    const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=100&fields=code,product_name,product_name_lt,brands,nutriments,quantity,countries_tags`;
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`OFF ${res.status} for ${query}`);
    data = await res.json();
    if (cacheFile) writeFileSync(cacheFile, JSON.stringify(data));
  }
  const out = [];
  for (const p of data.hits ?? []) {
    const m = p.nutriments ?? {};
    const name = String(p.product_name_lt || p.product_name || "").replace(/\s+/g, " ").trim();
    const f = {
      code: String(p.code ?? ""),
      name: sentence(name),
      brand: cleanBrand(p.brands),
      kcal: m["energy-kcal_100g"] ?? (m["energy-kj_100g"] != null ? m["energy-kj_100g"] / 4.184 : null),
      protein: m.proteins_100g ?? null,
      carbs: m.carbohydrates_100g ?? null,
      fat: m.fat_100g ?? null,
      fiber: m.fiber_100g ?? null,
      sugar: m.sugars_100g ?? null,
      salt: m.salt_100g ?? null,
    };
    if (!/^[0-9]{8,14}$/.test(f.code) || name.length < 2 || taken.has(f.code)) continue;
    if (!(p.countries_tags ?? []).includes("en:lithuania") && !f.code.startsWith("477")) continue;
    const folded = fold(name);
    if (!nameRe.test(folded) || (excludeRe && excludeRe.test(folded))) continue;
    if (!plausible({ ...f, fiber: f.fiber ?? null })) continue;
    if (!energyConsistent({ ...f, fiber: f.fiber ?? null })) {
      report.skipped.push(`OFF ${name} (${f.code}): kcal ${f.kcal} does not match its macros – not imported`);
      continue;
    }
    out.push(f);
    if (out.length >= max) break;
  }
  return out;
}

const report = { usda: [], off: [], skipped: [] };
const usdaByKey = new Map();

await loadUsdaPool();
for (const [name, prep, desc] of LIST) {
  const f = await usdaFood(desc);
  if (f.error || !plausible(f)) {
    report.skipped.push(`USDA ${name} (${prep}): ${f.error ?? "implausible values"}`);
    continue;
  }
  usdaByKey.set(`${name}|${prep}`, f);
  report.usda.push(`${name} (${prep}) ← FDC ${f.fdcId} "${f.description}": ${f.kcal} kcal, B ${f.protein}, A ${f.carbs}, R ${f.fat}`);
}

const offRows = new Map();
for (const [query, nameRe, excludeRe, max] of PRODUCE_ONLY ? [] : OFF) {
  try {
    const found = await offSearch(query, nameRe, excludeRe, max, new Set(offRows.keys()));
    for (const f of found) if (!offRows.has(f.code)) offRows.set(f.code, { ...f, query });
    if (!found.length) report.skipped.push(`OFF "${query}" ${nameRe}: no Lithuanian product with complete, consistent values`);
  } catch (e) {
    report.skipped.push(`OFF "${query}": ${e.message}`);
  }
  await sleep(600);
}
for (const f of offRows.values()) report.off.push(`[${f.query}] ${f.name}${f.brand ? ` – ${f.brand}` : ""} (${f.code}): ${r1(f.kcal)} kcal, B ${f.protein}, A ${f.carbs}, R ${f.fat}`);

// ── SQL ──
const lines = [];
lines.push("-- Shared food library from real sources (generated by scripts/build-food-seed.mjs).");
lines.push("-- USDA FoodData Central SR Legacy (public domain): source 'seed', source_ref 'usda-fdc:<id>'.");
lines.push("-- Open Food Facts (ODbL): source 'off', source_ref = barcode. Values per 100 g as published.");
lines.push("-- Idempotent: keyed by (source, source_ref) / barcode; re-running never duplicates.");
lines.push("");
lines.push("create unique index if not exists foods_shared_source_ref on public.foods (source, source_ref) where user_id is null and source_ref is not null and source_ref <> 'manual-example';");
lines.push("");
if (!PRODUCE_ONLY) lines.push("-- 1. Old unsourced seed rows: take the USDA values (diary history keeps its own snapshot).");
for (const [oldName, oldPrep, target] of PRODUCE_ONLY ? [] : OLD_SEED) {
  if (target === null) {
    lines.push(`update public.foods set is_estimate = true, source_ref = 'manual-example', updated_at = now()`);
    lines.push(`  where user_id is null and source = 'seed' and (source_ref is null or source_ref = 'manual-example') and name = ${q(oldName)} and preparation = ${q(oldPrep)};`);
    continue;
  }
  const f = usdaByKey.get(target);
  if (!f) {
    lines.push(`-- (no USDA match for ${oldName}: marked as manual example)`);
    lines.push(`update public.foods set is_estimate = true, source_ref = 'manual-example', updated_at = now() where user_id is null and source = 'seed' and (source_ref is null or source_ref = 'manual-example') and name = ${q(oldName)} and preparation = ${q(oldPrep)};`);
    continue;
  }
  const [newName] = target.split("|");
  lines.push(
    `update public.foods set name = ${q(newName)}, kcal_100g = ${n(r1(f.kcal))}, protein_100g = ${n(r2(f.protein))}, carbs_100g = ${n(r2(f.carbs))}, fat_100g = ${n(r2(f.fat))}, fiber_100g = ${n(f.fiber === null ? null : r2(f.fiber))}, sugar_100g = ${n(f.sugar === null ? null : r2(f.sugar))}, salt_100g = ${n(f.salt)}, source_ref = ${q(`usda-fdc:${f.fdcId}`)}, is_estimate = false, updated_at = now()`,
  );
  lines.push(`  where user_id is null and source = 'seed' and (source_ref is null or source_ref = 'manual-example') and name = ${q(oldName)} and preparation = ${q(oldPrep)};`);
}
lines.push("");
lines.push(PRODUCE_ONLY ? "-- Fruits, berries and vegetables (USDA)." : "-- 2. Generic foods (USDA). Rows updated above already carry their source_ref, so they are skipped here.");
lines.push("insert into public.foods (name, preparation, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, sugar_100g, salt_100g, source, source_ref, is_estimate) values");
const usdaValues = [];
for (const [name, prep] of LIST) {
  const f = usdaByKey.get(`${name}|${prep}`);
  if (!f) continue;
  usdaValues.push(
    `  (${q(name)}, ${q(prep)}, ${n(r1(f.kcal))}, ${n(r2(f.protein))}, ${n(r2(f.carbs))}, ${n(r2(f.fat))}, ${n(f.fiber === null ? null : r2(f.fiber))}, ${n(f.sugar === null ? null : r2(f.sugar))}, ${n(f.salt)}, 'seed', ${q(`usda-fdc:${f.fdcId}`)}, false)`,
  );
}
lines.push(usdaValues.join(",\n"));
lines.push("on conflict (source, source_ref) where user_id is null and source_ref is not null and source_ref <> 'manual-example' do nothing;");
lines.push("");
if (offRows.size) {
  lines.push("-- 3. Lithuanian packaged products (Open Food Facts).");
  lines.push("insert into public.foods (name, brand, barcode, preparation, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, sugar_100g, salt_100g, source, source_ref, is_estimate) values");
  lines.push(
    [...offRows.values()]
      .map(
        (f) =>
          `  (${q(f.name.slice(0, 200))}, ${q(f.brand ? f.brand.slice(0, 120) : null)}, ${q(f.code)}, 'na', ${n(r1(f.kcal))}, ${n(r2(f.protein))}, ${n(r2(f.carbs))}, ${n(r2(f.fat))}, ${n(f.fiber === null ? null : r2(f.fiber))}, ${n(f.sugar === null ? null : r2(f.sugar))}, ${n(f.salt === null ? null : r2(f.salt))}, 'off', ${q(f.code)}, false)`,
      )
      .join(",\n"),
  );
  lines.push("on conflict do nothing;");
}

writeFileSync(OUT, `${lines.join("\n")}\n`);
console.log(JSON.stringify(report, null, 2));
