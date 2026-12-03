import "server-only";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/dal/profile";
import { agePolicy } from "@/lib/safety/age";
import { toVilniusDate } from "@/lib/date";
import type { BodyEntry } from "@/lib/body-progress";

export const PHOTO_BUCKET = "progress-photos";
const SIGNED_URL_SECONDS = 60 * 60;

export interface BodyProgressData {
  userId: string;
  entries: BodyEntry[];
  /** Short-lived signed URLs for private photos, keyed by storage path. */
  photoUrls: Record<string, string>;
  heightCm: number | null;
  isMinor: boolean;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function getBodyProgress(): Promise<BodyProgressData> {
  const { user, supabase } = await requireUser();
  const { profile } = await getProfile();
  const res = await supabase
    .from("body_metrics")
    .select("id, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm, arm_cm, thigh_cm, custom, notes, photo_path, created_at")
    .eq("user_id", user.id)
    .order("measured_on", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(2000);
  if (res.error) throw new Error(`Nepavyko įkelti kūno matavimų: ${res.error.message}`);

  const entries: BodyEntry[] = (res.data as Array<Record<string, unknown>>).map((r) => ({
    id: r.id as string,
    date: r.measured_on as string,
    weightKg: num(r.weight_kg),
    bodyFatPct: num(r.body_fat_pct),
    waistCm: num(r.waist_cm),
    chestCm: num(r.chest_cm),
    armCm: num(r.arm_cm),
    thighCm: num(r.thigh_cm),
    custom: Object.fromEntries(
      Object.entries((r.custom as Record<string, unknown> | null) ?? {}).flatMap(([k, v]) => (typeof v === "number" && Number.isFinite(v) ? [[k, v]] : [])),
    ),
    notes: (r.notes as string | null) ?? null,
    photoPath: (r.photo_path as string | null) ?? null,
  }));

  const paths = entries.flatMap((e) => (e.photoPath ? [e.photoPath] : []));
  const photoUrls: Record<string, string> = {};
  if (paths.length) {
    const signed = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of signed.data ?? []) if (s.path && s.signedUrl) photoUrls[s.path] = s.signedUrl;
  }

  return {
    userId: user.id,
    entries,
    photoUrls,
    heightCm: profile.height_cm,
    isMinor: agePolicy(profile.date_of_birth, toVilniusDate()).group !== "adult",
  };
}
