import "server-only";
import { requireUser } from "@/server/auth";
import type { StartFacts } from "@/lib/start-checklist";

/** Whether each first-run step has a real row yet (cheap existence checks, RLS-scoped). */
export async function getStartFacts(): Promise<StartFacts> {
  const { user, supabase } = await requireUser();
  const uid = user.id;
  const exists = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    const { count, error } = await q;
    return !error && (count ?? 0) > 0;
  };
  const [hasGoals, hasFood, hasScan, hasWater, hasMorning, hasEvening, hasWorkout] = await Promise.all([
    exists(supabase.from("daily_goals").select("id", { count: "exact", head: true }).eq("user_id", uid).limit(1)),
    exists(supabase.from("meal_items").select("id", { count: "exact", head: true }).eq("user_id", uid).limit(1)),
    exists(supabase.from("foods").select("id", { count: "exact", head: true }).eq("user_id", uid).not("barcode", "is", null).limit(1)),
    exists(supabase.from("water_logs").select("id", { count: "exact", head: true }).eq("user_id", uid).limit(1)),
    exists(supabase.from("morning_checkins").select("id", { count: "exact", head: true }).eq("user_id", uid).limit(1)),
    exists(supabase.from("evening_checkins").select("id", { count: "exact", head: true }).eq("user_id", uid).limit(1)),
    exists(supabase.from("workouts").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("is_template", false).not("finished_at", "is", null).limit(1)),
  ]);
  return { hasGoals, hasFood, hasScan, hasWater, hasCheckin: hasMorning || hasEvening, hasWorkout };
}
