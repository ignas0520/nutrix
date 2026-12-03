import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/server/supabase/server";

/**
 * Data Access Layer entry point: verified current user or redirect to /login.
 * Uses getUser(), which validates the session with Supabase Auth.
 * user_id for every write must come from here — never from client input.
 */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  return { user: data.user, supabase };
});
