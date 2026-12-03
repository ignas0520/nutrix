"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { Logo } from "./logo";
import { NAV_ITEMS, isActive } from "./nav-config";

/** Desktop navigation (md and up). */
export function Sidebar({ footer }: { footer?: React.ReactNode }) {
  const pathname = usePathname();
  const main = NAV_ITEMS.filter((i) => i.href !== "/settings");
  const settings = NAV_ITEMS.find((i) => i.href === "/settings")!;

  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-3 py-5 md:flex">
      <Link href="/dashboard" className="mb-8 rounded-lg px-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <Logo />
      </Link>
      <nav aria-label={t("nav.mainNavigation")} className="flex flex-1 flex-col gap-1">
        {main.map((item) => (
          <SidebarLink key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
      </nav>
      <div className="flex flex-col gap-1 border-t border-sidebar-border pt-3">
        <SidebarLink item={settings} active={isActive(pathname, settings.href)} />
        {footer}
      </div>
    </aside>
  );
}

function SidebarLink({ item, active }: { item: (typeof NAV_ITEMS)[number]; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors outline-none",
        "hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
        active && "bg-sidebar-accent text-foreground",
      )}
    >
      <Icon className={cn("size-[18px] transition-colors", active ? "text-primary" : "group-hover:text-foreground")} aria-hidden />
      {t(item.labelKey)}
      {active ? <span aria-hidden className="ml-auto size-1.5 rounded-full bg-primary" /> : null}
    </Link>
  );
}
