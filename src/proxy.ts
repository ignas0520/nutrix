import type { NextRequest } from "next/server";
import { updateSession } from "@/server/supabase/proxy-session";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Skip static assets, images, the service worker and icons.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js|icons/|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
