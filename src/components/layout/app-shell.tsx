import Link from "next/link";
import { Sidebar } from "./sidebar";
import { BottomNav } from "./bottom-nav";
import { Logo } from "./logo";

/**
 * Responsive app frame: sidebar on desktop, top bar + bottom nav on mobile.
 * Content gets bottom padding so the fixed bottom nav never covers it.
 */
export function AppShell({
  children,
  sidebarFooter,
  moreFooter,
}: {
  children: React.ReactNode;
  sidebarFooter?: React.ReactNode;
  /** Rendered at the bottom of the mobile "Daugiau" sheet (e.g. sign out). */
  moreFooter?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh w-full">
      <Sidebar footer={sidebarFooter} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center border-b border-border bg-background/85 px-4 pt-safe backdrop-blur-xl md:hidden">
          <Link href="/dashboard" aria-label="NUTRIX">
            <Logo />
          </Link>
        </header>
        <main
          id="content"
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+2rem)] md:px-8 md:pt-10 md:pb-12"
        >
          {children}
        </main>
      </div>
      <BottomNav footer={moreFooter} />
    </div>
  );
}
