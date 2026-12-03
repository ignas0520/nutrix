"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { BOTTOM_NAV, MORE_NAV, isActive, type NavItem } from "./nav-config";
import { QuickAddButton } from "./quick-add";

/** Mobile navigation (below md): 4 sections + "Daugiau" sheet. */
export function BottomNav({ footer }: { footer?: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const moreActive = MORE_NAV.some((i) => isActive(pathname, i.href));

  return (
    <nav
      aria-label={t("nav.mainNavigation")}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 pb-safe backdrop-blur-xl md:hidden"
    >
      <ul className="mx-auto grid h-(--bottom-nav-h) max-w-md grid-cols-5 items-center px-2">
        {BOTTOM_NAV.map((item) =>
          item.href === "/scanner" ? (
            <li key={item.href} className="flex justify-center">
              <QuickAddButton active={isActive(pathname, item.href)} />
            </li>
          ) : (
            <li key={item.href}>
              <TabLink item={item} active={isActive(pathname, item.href)} />
            </li>
          ),
        )}
        <li>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button type="button" className={tabClass(moreActive)} aria-current={moreActive ? "page" : undefined}>
                <Menu className={cn("size-[22px]", moreActive && "text-primary")} aria-hidden />
                <span>{t("nav.more")}</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-3xl border-border bg-card pb-safe">
              <SheetHeader>
                <SheetTitle>{t("nav.moreSections")}</SheetTitle>
                <SheetDescription className="sr-only">{t("nav.moreSections")}</SheetDescription>
              </SheetHeader>
              <ul className="grid grid-cols-2 gap-2 px-4">
                {MORE_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex h-14 items-center gap-3 rounded-2xl bg-muted px-4 text-sm font-medium transition-colors active:bg-accent",
                          active && "ring-1 ring-primary/50",
                        )}
                      >
                        <Icon className={cn("size-5", active ? "text-primary" : "text-muted-foreground")} aria-hidden />
                        {t(item.labelKey)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {footer ? <div className="mx-4 mb-4 border-t border-border pt-2">{footer}</div> : <div className="pb-4" />}
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}

const tabClass = (active: boolean) =>
  cn(
    "flex h-14 w-full flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium outline-none select-none",
    "focus-visible:ring-3 focus-visible:ring-ring/50",
    active ? "text-foreground" : "text-muted-foreground",
  );

function TabLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
      <Icon className={cn("size-[22px]", active && "text-primary")} aria-hidden />
      <span>{t(item.labelKey)}</span>
    </Link>
  );
}

