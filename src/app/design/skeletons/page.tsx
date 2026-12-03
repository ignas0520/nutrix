import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { ChartsSkeleton, ChatSkeleton, DashboardSkeleton, DiarySkeleton, PageSkeleton } from "@/components/common/page-skeletons";
import { ConfirmDemo } from "./confirm-demo";

export const metadata = { title: "Įkėlimo peržiūra" };

const VIEWS = { dashboard: DashboardSkeleton, diary: DiarySkeleton, charts: ChartsSkeleton, chat: ChatSkeleton, page: PageSkeleton } as const;

/** Dev-only: loading skeletons (?view=dashboard|diary|charts|chat|page) and the confirm dialog (?view=confirm). */
export default async function SkeletonsPreview({ searchParams }: PageProps<"/design/skeletons">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view } = await searchParams;
  const View = VIEWS[(typeof view === "string" ? view : "dashboard") as keyof typeof VIEWS];
  return <AppShell>{view === "confirm" ? <ConfirmDemo /> : View ? <View /> : null}</AppShell>;
}
