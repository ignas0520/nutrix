import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./db-harness";

const ALICE = "33333333-3333-4333-8333-333333333333";
const migration = (f: string) => readFileSync(join(process.cwd(), "supabase", "migrations", f), "utf8");

let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
  await createUser(db, ALICE);
}, 60_000);

const count = async (sql: string) => (await db.query<{ n: number }>(sql)).rows[0]!.n;

describe("built-in exercise library", () => {
  it("covers every required muscle group and type", async () => {
    const groups = (await db.query<{ g: string }>("select distinct muscle_group as g from public.exercise_library where user_id is null")).rows.map((r) => r.g);
    for (const g of ["chest", "back", "shoulders", "biceps", "triceps", "legs", "glutes", "calves", "core"]) expect(groups).toContain(g);
    const types = (await db.query<{ t: string }>("select distinct exercise_type as t from public.exercise_library where user_id is null")).rows.map((r) => r.t);
    expect(types.sort()).toEqual(["bodyweight", "cable", "free_weight", "machine"]);
  });

  it("has the requested exercises with Lithuanian + English names", async () => {
    for (const slug of ["bench-press", "pec-deck", "chest-supported-row", "hack-squat", "hip-thrust", "standing-calf-raise", "cable-crunch", "preacher-curl", "plank"]) {
      const r = await db.query<{ name: string; name_en: string }>("select name, name_en from public.exercise_library where user_id is null and slug = $1", [slug]);
      expect(r.rows, slug).toHaveLength(1);
      expect(r.rows[0]!.name.length).toBeGreaterThan(2);
      expect(r.rows[0]!.name_en.length).toBeGreaterThan(2);
    }
  });

  it("re-running the migration does not duplicate exercises", async () => {
    const before = await count("select count(*)::int as n from public.exercise_library");
    await db.exec(migration("20261130151950_exercise_library.sql"));
    expect(await count("select count(*)::int as n from public.exercise_library")).toBe(before);
    expect(await count("select count(*)::int as n from (select slug from public.exercise_library where user_id is null group by slug having count(*) > 1) d")).toBe(0);
  });

  it("users still cannot change built-in exercises", async () => {
    await asUser(db, ALICE, () => db.query("update public.exercise_library set name = 'x' where slug = 'bench-press'"));
    const r = await db.query<{ name: string }>("select name from public.exercise_library where slug = 'bench-press' and user_id is null");
    expect(r.rows[0]!.name).toBe("Spaudimas gulint");
  });
});

describe("shared food library", () => {
  it("every shared food records where its values come from", async () => {
    const unsourced = await count("select count(*)::int as n from public.foods where user_id is null and source_ref is null");
    expect(unsourced).toBe(0);
    expect(await count("select count(*)::int as n from public.foods where user_id is null and source = 'off' and barcode is null")).toBe(0);
  });

  it("keeps raw and cooked versions apart", async () => {
    const r = await db.query<{ preparation: string }>("select preparation from public.foods where user_id is null and name = 'Ryžiai, balti'");
    expect(r.rows.map((x) => x.preparation).sort()).toEqual(["cooked", "raw"]);
  });

  it("re-running the migration does not duplicate foods", async () => {
    const before = await count("select count(*)::int as n from public.foods");
    await db.exec(migration("20261130152415_food_library.sql"));
    expect(await count("select count(*)::int as n from public.foods")).toBe(before);
  });

  it("upgrades a database that still has the old unsourced seed rows (production state)", async () => {
    await db.exec("delete from public.foods where user_id is null");
    await db.exec(`insert into public.foods (name, preparation, kcal_100g, protein_100g, carbs_100g, fat_100g, fiber_100g, source) values
      ('Ryžiai, balti', 'raw', 360, 6.6, 79.0, 0.6, 1.0, 'seed'),
      ('Ryžiai, balti', 'cooked', 130, 2.7, 28.2, 0.3, 0.4, 'seed'),
      ('Makaronai (kvietiniai)', 'raw', 371, 13.0, 75.0, 1.5, 3.2, 'seed'),
      ('Makaronai (kvietiniai)', 'cooked', 158, 5.8, 31.0, 0.9, 1.8, 'seed'),
      ('Avižiniai dribsniai', 'raw', 379, 13.2, 67.7, 6.5, 10.1, 'seed'),
      ('Vištienos krūtinėlė', 'raw', 120, 22.5, 0.0, 2.6, 0.0, 'seed'),
      ('Vištienos krūtinėlė', 'cooked', 165, 31.0, 0.0, 3.6, 0.0, 'seed'),
      ('Jautienos faršas 15 %', 'raw', 215, 18.6, 0.0, 15.0, 0.0, 'seed'),
      ('Kiaušinis', 'raw', 143, 12.6, 0.7, 9.5, 0.0, 'seed'),
      ('Varškė 9 %', 'na', 159, 16.7, 2.0, 9.0, 0.0, 'seed'),
      ('Graikiškas jogurtas 2 %', 'na', 73, 9.9, 3.9, 2.0, 0.0, 'seed'),
      ('Bananas', 'raw', 89, 1.1, 22.8, 0.3, 2.6, 'seed'),
      ('Obuolys', 'raw', 52, 0.3, 13.8, 0.2, 2.4, 'seed'),
      ('Brokoliai', 'raw', 34, 2.8, 6.6, 0.4, 2.6, 'seed'),
      ('Bulvės', 'raw', 77, 2.0, 17.5, 0.1, 2.2, 'seed'),
      ('Bulvės, virtos', 'cooked', 87, 1.9, 20.1, 0.1, 1.8, 'seed'),
      ('Ruginė duona', 'na', 259, 8.5, 48.3, 3.3, 5.8, 'seed'),
      ('Alyvuogių aliejus', 'na', 884, 0.0, 0.0, 100.0, 0.0, 'seed')`);
    await db.exec(migration("20261130152415_food_library.sql"));
    expect(await count("select count(*)::int as n from public.foods where user_id is null and source_ref is null")).toBe(0);
    // Rows without a sourced match are kept but clearly marked as manual examples (estimates).
    const manual = (await db.query<{ name: string; is_estimate: boolean }>("select name, is_estimate from public.foods where source_ref = 'manual-example' order by name")).rows;
    expect(manual.map((r) => r.name)).toContain("Varškė 9 %");
    expect(manual.every((r) => r.is_estimate)).toBe(true);
    // No duplicate shared rows for the same source.
    expect(await count("select count(*)::int as n from (select source, source_ref from public.foods where user_id is null and source_ref <> 'manual-example' group by 1, 2 having count(*) > 1) d")).toBe(0);
    // And a second run is still a no-op.
    const before = await count("select count(*)::int as n from public.foods");
    await db.exec(migration("20261130152415_food_library.sql"));
    expect(await count("select count(*)::int as n from public.foods")).toBe(before);
  });

  it("does not write anything into user diaries", async () => {
    expect(await count("select count(*)::int as n from public.meal_items")).toBe(0);
    expect(await count("select count(*)::int as n from public.meals")).toBe(0);
  });
});
