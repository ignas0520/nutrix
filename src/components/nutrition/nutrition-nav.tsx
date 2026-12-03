"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/nutrition", label: "Dienoraštis", exact: true },
  { href: "/nutrition/recipes", label: "Receptai" },
  { href: "/nutrition/foods", label: "Mano produktai" },
] as const;

export function NutritionNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Mitybos skiltys" className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {TABS.map((t) => {
        const active = "exact" in t ? pathname === t.href || pathname === "/nutrition/add" : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              active ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
