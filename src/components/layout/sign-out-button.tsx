"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/server/actions/auth";
import { rememberUser } from "@/lib/outbox-store";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/**
 * Form posting to the signOut server action (works without JS). Also forgets
 * this device's "last user", so the offline page stops offering quick logs.
 * Unsent outbox entries stay keyed to their user and sync at their next sign-in.
 */
export function SignOutButton({ email, className }: { email?: string; className?: string }) {
  return (
    <form action={signOut} onSubmit={() => rememberUser(null)} className={className}>
      <button
        type="submit"
        className={cn(
          "group flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-muted-foreground transition-colors outline-none",
          "hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        )}
      >
        <LogOut className="size-[18px] shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t("common.signOut")}</span>
          {email ? <span className="block truncate text-xs">{email}</span> : null}
        </span>
      </button>
    </form>
  );
}
