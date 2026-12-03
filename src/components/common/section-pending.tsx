import { Construction } from "lucide-react";
import { t, type TKey } from "@/i18n";
import { PageHeader } from "./page-header";
import { EmptyState } from "./states";

/**
 * Honest placeholder for a section that is not built yet: says which stage
 * will deliver it and offers no buttons that pretend to work.
 */
export function SectionPending({ titleKey, stage }: { titleKey: TKey; stage: number }) {
  const section = t(titleKey);
  return (
    <div className="space-y-6">
      <PageHeader title={section} />
      <EmptyState
        icon={Construction}
        title={t("stage.title", { section })}
        body={t("stage.body", { stage })}
      />
    </div>
  );
}
