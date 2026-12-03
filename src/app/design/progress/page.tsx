import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { ProgressView } from "@/components/progress/progress-view";
import { addDays, toVilniusDate } from "@/lib/date";
import type { BodyEntry } from "@/lib/body-progress";

export const metadata = { title: "Progreso peržiūra" };

/** Placeholder "photo" (SVG data URL) so the grid can be laid out without real images. */
const placeholder = (label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="100%" height="100%" fill="#1d232b"/><text x="50%" y="50%" fill="#8b95a3" font-family="sans-serif" font-size="22" text-anchor="middle">${label}</text></svg>`,
  )}`;

/** Dev-only layout check with SAMPLE data (?state=empty). Saving needs a session. */
export default async function ProgressPreview({ searchParams }: PageProps<"/design/progress">) {
  if (process.env.NODE_ENV === "production") notFound();
  const { state } = await searchParams;
  const today = toVilniusDate();
  const entries: BodyEntry[] = [];
  const photoUrls: Record<string, string> = {};
  if (state !== "empty") {
    // ~2 months of weigh-ins: slow downward trend with realistic day-to-day noise.
    for (let i = 60; i >= 0; i--) {
      if (i % 3 === 1) continue;
      const noise = [0.6, -0.4, 0.2, -0.7, 0.9, -0.1, 0.3][i % 7]!;
      const date = addDays(today, -i);
      const weekly = i % 14 === 0;
      const photo = i % 28 === 0 ? `sample/${date}.jpg` : null;
      if (photo) photoUrls[photo] = placeholder(date);
      entries.push({
        id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
        date,
        weightKg: Math.round((74.5 - (60 - i) * 0.035 + noise) * 10) / 10,
        bodyFatPct: null,
        waistCm: weekly ? Math.round((84 - (60 - i) * 0.04) * 10) / 10 : null,
        chestCm: weekly ? 101 : null,
        armCm: weekly ? Math.round((34 + (60 - i) * 0.01) * 10) / 10 : null,
        thighCm: null,
        custom: weekly ? { Kaklas: 38 } : {},
        notes: null,
        photoPath: photo,
      });
    }
  }
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader eyebrow="Peržiūra · pavyzdiniai duomenys" title="Kūno progresas" />
        <ProgressView data={{ userId: "00000000-0000-4000-8000-000000000000", entries, photoUrls, heightCm: 178, isMinor: false }} today={today} />
      </div>
    </AppShell>
  );
}
