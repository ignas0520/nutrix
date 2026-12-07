import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createTestDb, createUser } from "./db-harness";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
  await createUser(db, ALICE);
  await createUser(db, BOB);
}, 60_000);

describe("signup trigger", () => {
  it("creates profile and preferences rows", async () => {
    const r = await db.query<{ n: number }>(
      "select count(*)::int as n from public.profiles where id in ($1, $2)",
      [ALICE, BOB],
    );
    expect(r.rows[0]?.n).toBe(2);
    const p = await db.query<{ n: number }>("select count(*)::int as n from public.user_preferences");
    expect(p.rows[0]?.n).toBe(2);
  });
});

describe("row level security", () => {
  it("a user sees only their own profile", async () => {
    const rows = await asUser(db, ALICE, async () =>
      (await db.query<{ id: string }>("select id from public.profiles")).rows,
    );
    expect(rows.map((r) => r.id)).toEqual([ALICE]);
  });

  it("step logs are private and unique per day", async () => {
    await asUser(db, ALICE, () =>
      db.query("insert into public.step_logs (user_id, day, steps) values ($1, '2026-11-28', 12000)", [ALICE]),
    );
    const bobSees = await asUser(db, BOB, async () =>
      (await db.query("select * from public.step_logs")).rows,
    );
    expect(bobSees).toHaveLength(0);

    // Upsert pattern used by the app for editing a day's steps
    await asUser(db, ALICE, () =>
      db.query(
        `insert into public.step_logs (user_id, day, steps) values ($1, '2026-11-28', 8000)
         on conflict (user_id, day) do update set steps = excluded.steps`,
        [ALICE],
      ),
    );
    const mine = await asUser(db, ALICE, async () =>
      (await db.query<{ steps: number }>("select steps from public.step_logs")).rows,
    );
    expect(mine).toEqual([{ steps: 8000 }]);
  });

  it("weekly goals and reminders are private to the owner", async () => {
    await asUser(db, ALICE, () =>
      db.query("update public.user_preferences set weekly_goals = '{\"enabled\": true}', reminders = '{\"enabled\": false}' where user_id = $1", [ALICE]),
    );
    const bobUpdated = await asUser(db, BOB, async () =>
      (await db.query("update public.user_preferences set weekly_goals = '{}' where user_id = $1", [ALICE])).affectedRows,
    );
    expect(bobUpdated).toBe(0);
    const bobSees = await asUser(db, BOB, async () => (await db.query<{ user_id: string }>("select user_id from public.user_preferences")).rows);
    expect(bobSees.map((r) => r.user_id)).toEqual([BOB]);
    const mine = await asUser(db, ALICE, async () =>
      (await db.query<{ weekly_goals: unknown }>("select weekly_goals from public.user_preferences")).rows,
    );
    expect(mine).toEqual([{ weekly_goals: { enabled: true } }]);
    // Must be a JSON object
    await expect(asUser(db, ALICE, () => db.query("update public.user_preferences set reminders = '[]' where user_id = $1", [ALICE]))).rejects.toThrow(/reminders_object/);
  });

  it("feedback is write-own, read-own", async () => {
    await asUser(db, ALICE, () =>
      db.query("insert into public.feedback (user_id, kind, message, page) values ($1, 'bug', 'Skeneris neranda produkto', '/scanner')", [ALICE]),
    );
    await expect(
      asUser(db, BOB, () => db.query("insert into public.feedback (user_id, message) values ($1, 'fake')", [ALICE])),
    ).rejects.toThrow(/row-level security/);
    const bobSees = await asUser(db, BOB, async () => (await db.query("select id from public.feedback")).rows);
    expect(bobSees).toHaveLength(0);
    const aliceSees = await asUser(db, ALICE, async () => (await db.query<{ kind: string }>("select kind from public.feedback")).rows);
    expect(aliceSees).toEqual([{ kind: "bug" }]);
    await expect(
      asUser(db, ALICE, () => db.query("insert into public.feedback (user_id, message) values ($1, 'x')", [ALICE])),
    ).rejects.toThrow(/check/);
  });

  it("cannot insert rows on behalf of another user", async () => {
    await expect(
      asUser(db, BOB, () =>
        db.query("insert into public.water_logs (user_id, day, ml) values ($1, '2026-11-28', 250)", [ALICE]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot update or delete another user's rows", async () => {
    const updated = await asUser(db, BOB, async () =>
      (await db.query("update public.step_logs set steps = 1 where user_id = $1", [ALICE])).affectedRows,
    );
    expect(updated).toBe(0);
    const deleted = await asUser(db, BOB, async () =>
      (await db.query("delete from public.step_logs where user_id = $1", [ALICE])).affectedRows,
    );
    expect(deleted).toBe(0);
  });

  it("shared catalogue is readable but not writable", async () => {
    const foods = await asUser(db, BOB, async () =>
      (await db.query<{ n: number }>("select count(*)::int as n from public.foods where user_id is null")).rows,
    );
    expect(foods[0]?.n).toBeGreaterThan(10);
    const changed = await asUser(db, BOB, async () =>
      (await db.query("update public.foods set kcal_100g = 1 where user_id is null")).affectedRows,
    );
    expect(changed).toBe(0);
  });

  it("cannot attach items to another user's meal", async () => {
    const mealId = await asUser(db, ALICE, async () =>
      (
        await db.query<{ id: string }>(
          "insert into public.meals (user_id, eaten_on, meal_type) values ($1, '2026-11-28', 'lunch') returning id",
          [ALICE],
        )
      ).rows[0]!.id,
    );
    await expect(
      asUser(db, BOB, () =>
        db.query(
          `insert into public.meal_items (user_id, meal_id, grams, food_name, kcal_100g, protein_100g, carbs_100g, fat_100g)
           values ($1, $2, 100, 'x', 100, 1, 1, 1)`,
          [BOB, mealId],
        ),
      ),
    ).rejects.toThrow(/not owned/);
  });

  it("morning check-in is one row per user per day", async () => {
    await asUser(db, ALICE, () =>
      db.query("insert into public.morning_checkins (user_id, day, sleep_hours) values ($1, '2026-11-29', 7.5)", [ALICE]),
    );
    await expect(
      asUser(db, ALICE, () =>
        db.query("insert into public.morning_checkins (user_id, day, sleep_hours) values ($1, '2026-11-29', 6)", [ALICE]),
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it("storage objects are limited to the user's own folder", async () => {
    await asUser(db, ALICE, () =>
      db.query("insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [`${ALICE}/front.jpg`]),
    );
    await expect(
      asUser(db, ALICE, () =>
        db.query("insert into storage.objects (bucket_id, name) values ('progress-photos', $1)", [`${BOB}/x.jpg`]),
      ),
    ).rejects.toThrow(/row-level security/);
    const bobSees = await asUser(db, BOB, async () => (await db.query("select * from storage.objects")).rows);
    expect(bobSees).toHaveLength(0);
  });
});

describe("stage 6: food search and meals", () => {
  it("search_text is lowercase and accent-free", async () => {
    const r = await db.query<{ search_text: string }>(
      "select search_text from public.foods where name = 'Vištienos krūtinėlė' limit 1",
    );
    expect(r.rows[0]?.search_text).toBe("vistienos krutinele ");
  });

  it("only one diary meal per type per day, templates exempt", async () => {
    await asUser(db, BOB, () =>
      db.query("insert into public.meals (user_id, eaten_on, meal_type) values ($1, '2026-11-20', 'dinner')", [BOB]),
    );
    await expect(
      asUser(db, BOB, () =>
        db.query("insert into public.meals (user_id, eaten_on, meal_type) values ($1, '2026-11-20', 'dinner')", [BOB]),
      ),
    ).rejects.toThrow(/duplicate key/);
    await asUser(db, BOB, () =>
      db.query("insert into public.meals (user_id, meal_type, is_template, name) values ($1, 'dinner', true, 'A'), ($1, 'dinner', true, 'B')", [BOB]),
    );
  });

  it("users cannot favourite another user's private food", async () => {
    const foodId = await asUser(db, ALICE, async () =>
      (
        await db.query<{ id: string }>(
          "insert into public.foods (user_id, name, kcal_100g, protein_100g, carbs_100g, fat_100g, source) values ($1, 'Mano', 100, 1, 1, 1, 'manual') returning id",
          [ALICE],
        )
      ).rows[0]!.id,
    );
    await expect(
      asUser(db, BOB, () => db.query("insert into public.favorite_foods (user_id, food_id) values ($1, $2)", [BOB, foodId])),
    ).rejects.toThrow(/not owned/);
  });
});

describe("offline outbox", () => {
  it("a water entry synced twice with the same client id is stored once", async () => {
    const clientId = "5b1e7c1a-3d2f-4c6b-9a8e-0f1e2d3c4b5a";
    const sql =
      "insert into public.water_logs (user_id, day, ml, client_id) values ($1, '2026-11-29', 330, $2) on conflict (user_id, client_id) do nothing";
    await asUser(db, ALICE, () => db.query(sql, [ALICE, clientId]));
    await asUser(db, ALICE, () => db.query(sql, [ALICE, clientId]));
    const r = await asUser(db, ALICE, async () =>
      (await db.query<{ n: number }>("select count(*)::int as n from public.water_logs where client_id = $1", [clientId])).rows,
    );
    expect(r[0]?.n).toBe(1);
  });

  it("entries without a client id are not deduplicated", async () => {
    const sql = "insert into public.water_logs (user_id, day, ml) values ($1, '2026-11-27', 200)";
    await asUser(db, ALICE, () => db.query(sql, [ALICE]));
    await asUser(db, ALICE, () => db.query(sql, [ALICE]));
    const r = await asUser(db, ALICE, async () =>
      (await db.query<{ n: number }>("select count(*)::int as n from public.water_logs where day = '2026-11-27'")).rows,
    );
    expect(r[0]?.n).toBe(2);
  });
});

describe("ai usage events", () => {
  it("are private, and users cannot delete their own history", async () => {
    await asUser(db, ALICE, () => db.query("insert into public.ai_usage_events (user_id, kind) values ($1, 'food_photo')", [ALICE]));
    const bobSees = await asUser(db, BOB, async () => (await db.query("select * from public.ai_usage_events")).rows);
    expect(bobSees).toHaveLength(0);
    await asUser(db, ALICE, () => db.query("delete from public.ai_usage_events where user_id = $1", [ALICE]));
    const left = await asUser(db, ALICE, async () => (await db.query("select * from public.ai_usage_events")).rows);
    expect(left).toHaveLength(1);
    await expect(
      asUser(db, BOB, () => db.query("insert into public.ai_usage_events (user_id, kind) values ($1, 'food_photo')", [ALICE])),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("table privileges come from migrations", () => {
  it("signed-in users can read their profile without harness grants", async () => {
    const rows = await asUser(db, ALICE, async () => (await db.query("select id from public.profiles")).rows);
    expect(rows).toHaveLength(1);
  });

  it("anonymous role has no access to user data", async () => {
    await db.query("set role anon");
    try {
      await expect(db.query("select * from public.profiles")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.foods")).rejects.toThrow(/permission denied/);
    } finally {
      await db.query("reset role");
    }
  });

  it("users cannot create or delete profile rows directly", async () => {
    await expect(
      asUser(db, ALICE, () => db.query("delete from public.profiles where id = $1", [ALICE])),
    ).rejects.toThrow(/permission denied/);
  });
});
