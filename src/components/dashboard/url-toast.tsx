"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const MESSAGES: Record<string, string> = {
  welcome: "Profilis sukurtas. Sveiki atvykę į NUTRIX!",
  password: "Slaptažodis pakeistas.",
};

/** Shows a one-time toast for ?welcome=1 / ?password=updated, then cleans the URL. */
export function UrlToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const key = params.has("welcome") ? "welcome" : params.get("password") === "updated" ? "password" : null;
    if (!key) return;
    toast.success(MESSAGES[key]);
    router.replace(pathname, { scroll: false });
  }, [params, router, pathname]);
  return null;
}
