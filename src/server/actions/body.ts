"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { PHOTO_BUCKET } from "@/server/dal/body";
import { toVilniusDate } from "@/lib/date";
import { bodyEntrySchema, isOwnPhotoPath } from "@/lib/validation/body";
import { isAllowedDiaryDate, uuid } from "@/lib/validation/nutrition";
import type { ActionResult } from "./nutrition";

function refresh() {
  revalidatePath("/progress");
  revalidatePath("/dashboard");
  revalidatePath("/settings");
  revalidatePath("/activity");
}

/** Create or update a body-metrics entry. Photo (if any) was uploaded by the browser to the user's own folder. */
export async function saveBodyEntry(input: unknown): Promise<ActionResult> {
  const parsed = bodyEntrySchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { status: "error", message: Object.values(fieldErrors)[0] ?? "Patikrinkite laukus.", fieldErrors };
  }
  const v = parsed.data;
  if (!isAllowedDiaryDate(v.date, toVilniusDate())) return { status: "error", message: "Negalima įrašyti ateities dienai." };
  const { user, supabase } = await requireUser();
  if (v.photoPath && !isOwnPhotoPath(v.photoPath, user.id)) return { status: "error", message: "Neteisinga nuotrauka." };

  const row = {
    measured_on: v.date,
    weight_kg: v.weightKg ?? null,
    body_fat_pct: v.bodyFatPct ?? null,
    waist_cm: v.waistCm ?? null,
    chest_cm: v.chestCm ?? null,
    arm_cm: v.armCm ?? null,
    thigh_cm: v.thighCm ?? null,
    custom: v.customRecord,
    notes: v.notes,
    photo_path: v.photoPath ?? null,
  };

  if (v.id) {
    const old = await supabase.from("body_metrics").select("photo_path").eq("id", v.id).eq("user_id", user.id).maybeSingle();
    if (!old.data) return { status: "error", message: "Įrašas nerastas." };
    const { error } = await supabase.from("body_metrics").update(row).eq("id", v.id).eq("user_id", user.id);
    if (error) return { status: "error", message: "Nepavyko išsaugoti." };
    const oldPath = old.data.photo_path as string | null;
    if (oldPath && oldPath !== row.photo_path) await supabase.storage.from(PHOTO_BUCKET).remove([oldPath]);
    refresh();
    return { status: "success", message: "Įrašas atnaujintas." };
  }
  const { error } = await supabase.from("body_metrics").insert({ ...row, user_id: user.id });
  if (error) return { status: "error", message: "Nepavyko išsaugoti." };
  refresh();
  return { status: "success", message: "Matavimas išsaugotas." };
}

/** Delete an entry and its photo file. */
export async function deleteBodyEntry(entryId: unknown): Promise<ActionResult> {
  const id = uuid.safeParse(entryId);
  if (!id.success) return { status: "error", message: "Neteisingas įrašas." };
  const { user, supabase } = await requireUser();
  const old = await supabase.from("body_metrics").select("photo_path").eq("id", id.data).eq("user_id", user.id).maybeSingle();
  if (!old.data) return { status: "error", message: "Įrašas nerastas." };
  const { error } = await supabase.from("body_metrics").delete().eq("id", id.data).eq("user_id", user.id);
  if (error) return { status: "error", message: "Nepavyko ištrinti." };
  const path = old.data.photo_path as string | null;
  if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  refresh();
  return { status: "success", message: "Įrašas ištrintas." };
}

/** Remove a photo that was uploaded but never attached (e.g. the form was cancelled). */
export async function discardUploadedPhoto(path: unknown): Promise<ActionResult> {
  const { user, supabase } = await requireUser();
  if (typeof path !== "string" || !isOwnPhotoPath(path, user.id)) return { status: "error", message: "Neteisinga nuotrauka." };
  const used = await supabase.from("body_metrics").select("id").eq("user_id", user.id).eq("photo_path", path).limit(1).maybeSingle();
  if (used.data) return { status: "success" };
  await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  return { status: "success" };
}
