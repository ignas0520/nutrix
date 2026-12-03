"use client";

import { createClient } from "@/lib/supabase/client";

const MAX_SIDE = 1600;
const BUCKET = "progress-photos";

/**
 * Re-encode a photo in the browser before upload:
 *  - respects EXIF orientation, then drops ALL metadata (including GPS
 *    location) because a canvas export carries none;
 *  - scales the long side to ≤ 1600 px, JPEG quality 0.85.
 */
export async function prepareImage(file: File, opts: { maxSide?: number; quality?: number } = {}): Promise<Blob> {
  const maxSide = opts.maxSide ?? MAX_SIDE;
  const quality = opts.quality ?? 0.85;
  if (!file.type.startsWith("image/")) throw new Error("Pasirinkite nuotrauką.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Nuotrauka per didelė (daugiau nei 25 MB).");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Šio formato nuotraukos nepavyko atidaryti. Pabandykite JPEG ar PNG.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Nepavyko apdoroti nuotraukos.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Nepavyko apdoroti nuotraukos.");
  return blob;
}

/** Upload to the user's private folder. Storage RLS only allows `<uid>/...`. */
export async function uploadProgressPhoto(userId: string, date: string, blob: Blob): Promise<string> {
  const path = `${userId}/${date}-${crypto.randomUUID()}.jpg`;
  const supabase = createClient();
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error("Nepavyko įkelti nuotraukos. Patikrinkite ryšį.");
  return path;
}
