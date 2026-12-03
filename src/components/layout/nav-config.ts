import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Bot,
  Dumbbell,
  LayoutDashboard,
  ScanBarcode,
  Settings,
  TrendingUp,
  Trophy,
  UtensilsCrossed,
} from "lucide-react";
import type { TKey } from "@/i18n";

export interface NavItem {
  href: string;
  labelKey: TKey;
  icon: LucideIcon;
}

/** The main sections, in sidebar order. */
export const NAV_ITEMS = [
  { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/nutrition", labelKey: "nav.nutrition", icon: UtensilsCrossed },
  { href: "/activity", labelKey: "nav.activity", icon: Activity },
  { href: "/scanner", labelKey: "nav.scanner", icon: ScanBarcode },
  { href: "/workouts", labelKey: "nav.workouts", icon: Dumbbell },
  { href: "/progress", labelKey: "nav.progress", icon: TrendingUp },
  { href: "/achievements", labelKey: "nav.achievements", icon: Trophy },
  { href: "/coach", labelKey: "nav.coach", icon: Bot },
  { href: "/analytics", labelKey: "nav.analytics", icon: BarChart3 },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
] as const satisfies readonly NavItem[];

/**
 * Mobile bottom bar holds 4 sections + "Daugiau". Scanner sits in the centre
 * as the primary one-handed action; the rest live in the "Daugiau" sheet.
 */
export const BOTTOM_NAV_HREFS = ["/dashboard", "/nutrition", "/scanner", "/workouts"] as const;

export const BOTTOM_NAV: readonly NavItem[] = BOTTOM_NAV_HREFS.map((href) => NAV_ITEMS.find((i) => i.href === href)!);
export const MORE_NAV: readonly NavItem[] = NAV_ITEMS.filter(
  (i) => !(BOTTOM_NAV_HREFS as readonly string[]).includes(i.href),
);

/** Active if the path is the item or one of its sub-pages. */
export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
