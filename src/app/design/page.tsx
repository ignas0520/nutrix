import { notFound } from "next/navigation";
import { Droplets, Footprints, Moon, Scale, UtensilsCrossed } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { PageHeader } from "@/components/common/page-header";
import { ProgressRing } from "@/components/common/progress-ring";
import { NutrientBar } from "@/components/common/nutrient-bar";
import { StatCard } from "@/components/common/stat-card";
import { DataBadge, EmptyState, ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatNumber, t } from "@/i18n";
import { ToastDemo } from "./toast-demo";

export const metadata = { title: "Dizaino sistema" };

/**
 * Development-only style guide. All numbers below are SAMPLE values for
 * checking the visual design; the page returns 404 in production builds.
 */
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const swatches = [
    ["background", "#0B0D10"],
    ["card", "#15191F"],
    ["surface", "#1D232B"],
    ["primary", "#A3E635"],
    ["protein", "#38BDF8"],
    ["carbs", "#FBBF24"],
    ["fat", "#F472B6"],
    ["fiber", "#34D399"],
    ["water", "#60A5FA"],
    ["destructive", "#F87171"],
  ] as const;

  return (
    <AppShell>
      <div className="space-y-10">
        <PageHeader
          eyebrow="Dev"
          title="Dizaino sistema"
          description="Tik kūrimo aplinkoje. Visi skaičiai šiame puslapyje yra pavyzdiniai."
        />

        <Section title="Spalvos">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {swatches.map(([name, hex]) => (
              <div key={name} className="overflow-hidden rounded-2xl ring-1 ring-foreground/[0.06]">
                <div className="h-14" style={{ background: hex }} />
                <div className="bg-card px-3 py-2 text-xs">
                  <p className="font-medium">{name}</p>
                  <p className="tabular text-muted-foreground">{hex}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Tipografija">
          <div className="space-y-2">
            <p className="text-3xl font-semibold tracking-tight">Tavo mityba. Tavo progresas.</p>
            <p className="text-xl font-semibold">Antraštė ąčęėįšųūž</p>
            <p>Pagrindinis tekstas — vienoda, rami tipografija.</p>
            <p className="text-sm text-muted-foreground">Antrinis tekstas ir paaiškinimai.</p>
            <p className="tabular text-2xl font-semibold">{formatNumber(12480)} žingsn.</p>
          </div>
        </Section>

        <Section title="Mygtukai">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg">Pridėti maistą</Button>
            <Button>Išsaugoti</Button>
            <Button variant="secondary">Atšaukti</Button>
            <Button variant="outline">Redaguoti</Button>
            <Button variant="ghost">Daugiau</Button>
            <Button variant="destructive">Ištrinti</Button>
            <Button disabled>Išjungta</Button>
            <ToastDemo />
          </div>
        </Section>

        <Section title="Dienos apžvalga (pavyzdys)">
          <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
            <Card>
              <CardContent className="flex flex-col items-center gap-6 sm:flex-row">
                <ProgressRing value={0.68} size={140} thickness={12} label="Suvartota 1 640 kcal">
                  <div>
                    <p className="tabular text-2xl font-semibold">{formatNumber(1640)}</p>
                    <p className="text-xs text-muted-foreground">kcal</p>
                  </div>
                </ProgressRing>
                <div className="flex gap-4">
                  <ProgressRing value={0.82} size={64} thickness={7} color="protein" label="Baltymai">
                    <span className="tabular text-xs font-medium">82%</span>
                  </ProgressRing>
                  <ProgressRing value={0.55} size={64} thickness={7} color="carbs" label="Angliavandeniai">
                    <span className="tabular text-xs font-medium">55%</span>
                  </ProgressRing>
                  <ProgressRing value={1.12} size={64} thickness={7} color="fat" label="Riebalai">
                    <span className="tabular text-xs font-medium">112%</span>
                  </ProgressRing>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Maistinės medžiagos</CardTitle>
                <CardDescription>Tikslai yra orientyrai, ne ribos.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <NutrientBar label={t("nutrients.protein")} value={98} target={120} unit="g" color="protein" />
                <NutrientBar label={t("nutrients.carbs")} value={182} unit="g" color="carbs" />
                <NutrientBar label={t("nutrients.fat")} value={61} unit="g" color="fat" />
                <NutrientBar label={t("nutrients.fiber")} value={19} target={30} unit="g" color="fiber" incomplete />
                <NutrientBar label={t("nutrients.water")} value={1500} target={2500} unit="ml" color="water" />
              </CardContent>
            </Card>
          </div>
        </Section>

        <Section title="Rodiklių kortelės">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <StatCard label="Žingsniai" value={formatNumber(8420)} icon={Footprints} />
            <StatCard label="Svoris" value="72,4" unit="kg" icon={Scale} hint="7 d. vidurkis: 72,6 kg" />
            <StatCard label="Miegas" value="7,5" unit="val." icon={Moon} />
            <StatCard label="Vanduo" value={null} icon={Droplets} hint="Šiandien neįrašyta" />
            <StatCard
              label="Aktyvumas"
              value="180–330"
              unit="kcal"
              icon={UtensilsCrossed}
              badge={<DataBadge status="estimate" />}
            />
          </div>
        </Section>

        <Section title="Formos">
          <Card className="max-w-md">
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="d-food">Produktas</Label>
                <Input id="d-food" placeholder="pvz. avižiniai dribsniai" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="d-grams">Kiekis (g)</Label>
                <Input id="d-grams" inputMode="decimal" placeholder="100" />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="d-pe">Ar šiandien buvo kūno kultūros pamoka?</Label>
                <Switch id="d-pe" />
              </div>
              <Tabs defaultValue="7">
                <TabsList>
                  <TabsTrigger value="7">7 d.</TabsTrigger>
                  <TabsTrigger value="30">30 d.</TabsTrigger>
                  <TabsTrigger value="90">90 d.</TabsTrigger>
                  <TabsTrigger value="all">Visi</TabsTrigger>
                </TabsList>
              </Tabs>
            </CardContent>
          </Card>
        </Section>

        <Section title="Būsenos">
          <div className="grid gap-4 md:grid-cols-2">
            <EmptyState
              icon={UtensilsCrossed}
              title="Šiandien dar nieko neįrašyta"
              body="Pridėkite pirmą valgį arba nuskenuokite produkto brūkšninį kodą."
            />
            <div className="space-y-4">
              <ErrorState title={t("errors.network")} />
              <div className="flex flex-wrap gap-2">
                <DataBadge status="estimate" />
                <DataBadge status="confirmed" />
                <DataBadge status="unsynced" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-20 w-full rounded-2xl" />
              </div>
            </div>
          </div>
        </Section>
      </div>
    </AppShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-medium uppercase tracking-[0.14em] text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}
