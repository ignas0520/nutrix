import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Instant placeholders shown by `loading.tsx` while a screen's data loads.
 * Shapes follow the real layouts so content lands in place without jumping.
 */

function Frame({ children, className, label = "Įkeliama…" }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("mx-auto w-full space-y-6", className)}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

const Card = ({ className, children }: { className?: string; children?: React.ReactNode }) => (
  <div className={cn("rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]", className)}>{children}</div>
);

function Header({ eyebrow = true }: { eyebrow?: boolean }) {
  return (
    <div className="space-y-2">
      {eyebrow ? <Skeleton className="h-3 w-24" /> : null}
      <Skeleton className="h-7 w-48" />
    </div>
  );
}

function Rows({ n = 4 }: { n?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Generic screen: title + a few cards with rows. */
export function PageSkeleton({ className }: { className?: string }) {
  return (
    <Frame className={cn("max-w-3xl", className)}>
      <Header />
      <Card>
        <Rows n={3} />
      </Card>
      <Card>
        <Rows n={4} />
      </Card>
    </Frame>
  );
}

export function DashboardSkeleton() {
  return (
    <Frame>
      <Header />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {Array.from({ length: 9 }, (_, i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="space-y-4 lg:col-span-3">
          <Skeleton className="h-4 w-28" />
          <div className="flex items-center gap-5">
            <Skeleton className="size-28 shrink-0 rounded-full" />
            <div className="flex-1 space-y-3">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        </Card>
        <Card className="space-y-3 lg:col-span-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-16 w-full rounded-2xl" />
        </Card>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
    </Frame>
  );
}

/** Food diary: day switcher, totals, meal sections. */
export function DiarySkeleton() {
  return (
    <Frame className="max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="size-11 rounded-xl" />
        <Skeleton className="h-5 w-36" />
        <Skeleton className="size-11 rounded-xl" />
      </div>
      <Card className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-2.5 w-full rounded-full" />
        <div className="grid grid-cols-3 gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      </Card>
      {Array.from({ length: 3 }, (_, i) => (
        <Card key={i} className="space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Rows n={2} />
        </Card>
      ))}
    </Frame>
  );
}

/** Analytics / progress: range tabs, stat tiles and charts. */
export function ChartsSkeleton() {
  return (
    <Frame className="max-w-5xl">
      <Header eyebrow={false} />
      <div className="flex gap-2">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-20 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <Card key={i} className="space-y-4">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </Card>
        ))}
      </div>
    </Frame>
  );
}

/** AI coach: conversation bubbles and composer. */
export function ChatSkeleton() {
  return (
    <Frame className="max-w-3xl">
      <Header eyebrow={false} />
      <div className="space-y-4">
        <Skeleton className="ml-auto h-12 w-2/3 rounded-3xl" />
        <Skeleton className="h-28 w-5/6 rounded-3xl" />
        <Skeleton className="ml-auto h-10 w-1/2 rounded-3xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
    </Frame>
  );
}
