import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SUGGESTED_TEMPLATES } from "./workout-suggestions";

describe("suggested templates", () => {
  it("only use built-in exercise slugs that exist in the library migration", () => {
    const sql = readFileSync("supabase/migrations/20261130151950_exercise_library.sql", "utf8");
    for (const t of SUGGESTED_TEMPLATES) for (const e of t.exercises) expect(sql, e.slug).toContain(`('${e.slug}',`);
  });
});
