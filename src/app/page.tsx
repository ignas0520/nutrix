import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Bot, Camera, Dumbbell, HeartPulse, ScanBarcode, ShieldCheck, Smartphone, Target, Trophy } from "lucide-react";

/** Signed-out home (signed-in users are redirected to /dashboard by the proxy). */

const FEATURES: Array<{ icon: LucideIcon; title: string; body: string }> = [
  { icon: ScanBarcode, title: "Skeneris", body: "Nuskenuokite brūkšninį kodą – produktas ir porcija atsiranda per kelias sekundes. Programa prisimena, kiek valgote paprastai." },
  { icon: Camera, title: "Maistas iš nuotraukos", body: "Nufotografuokite lėkštę ir, jei norite, aprašykite („faršas iki 20 %“). AI pasiūlo kiekius, jūs patvirtinate." },
  { icon: Target, title: "Orientyrai, ne ribos", body: "Kalorijų, baltymų, vandens ir žingsnių orientyrai pagal jūsų ūgį, svorį ir tikslą. Matote, kiek liko – be kaltės." },
  { icon: Dumbbell, title: "Treniruotės", body: "Šablonai, praėjusio karto rezultatai, poilsio laikmatis ir asmeniniai rekordai – viena ranka sporto salėje." },
  { icon: HeartPulse, title: "Savijauta ir atsistatymas", body: "Miegas, energija, maudimas per minutę. Tendencijos per dvi savaites – be diagnozių." },
  { icon: Bot, title: "AI treneris", body: "Klauskite apie mitybą ir treniruotes. Atsakymai remiasi jūsų tikrais įrašais, o ne spėlionėmis." },
];

const STEPS = [
  { n: "1", title: "Užsiregistruokite", body: "Ūgis, svoris, tikslas – apie 2 minutes." },
  { n: "2", title: "Gaukite orientyrus", body: "AI treneris pasiūlo dienos orientyrus, kuriuos galite pakeisti." },
  { n: "3", title: "Įrašinėkite, kaip patogu", body: "Skeneris, nuotrauka, paieška ar išsaugoti valgiai." },
];

function PhonePreview() {
  return (
    <figure aria-label="Pavyzdinis programos vaizdas" className="relative mx-auto w-full max-w-[17rem]">
      <div aria-hidden className="absolute -inset-10 -z-10 rounded-full bg-primary/15 blur-3xl" />
      <div className="rounded-[2.2rem] bg-card p-3 shadow-2xl shadow-black/40 ring-1 ring-foreground/10">
        <div className="space-y-3 rounded-[1.7rem] bg-background p-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 100 100" className="size-11" aria-hidden>
              <polygon points="50,4 91,27 91,73 50,96 9,73 9,27" className="fill-primary" />
              <text x="50" y="62" textAnchor="middle" className="fill-primary-foreground text-[34px] font-bold">
                7
              </text>
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">7 lygis · Nuoseklus</p>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full w-2/3 rounded-full bg-primary" />
              </div>
            </div>
          </div>
          <div className="grid place-items-center py-2">
            <div className="relative grid size-28 place-items-center">
              <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
                <circle cx="60" cy="60" r="50" className="fill-none stroke-muted" strokeWidth="11" />
                <circle cx="60" cy="60" r="50" className="fill-none stroke-primary" strokeWidth="11" strokeLinecap="round" strokeDasharray="314" strokeDashoffset="110" />
              </svg>
              <div className="text-center">
                <p className="text-xl font-semibold tabular-nums">1 560</p>
                <p className="text-[10px] text-muted-foreground">iš 2 400 kcal</p>
              </div>
            </div>
          </div>
          <div className="rounded-xl bg-muted px-3 py-2 text-[11px]">
            <p className="text-muted-foreground">Iki dienos orientyrų</p>
            <p>
              energija: <b>liko 840 kcal</b> · baltymai: <b>liko 35 g</b>
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-primary-foreground">
            <ScanBarcode className="size-4" aria-hidden />
            Skenuoti produktą
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[11px] text-muted-foreground">Pavyzdinis vaizdas</figcaption>
    </figure>
  );
}

const cta = "inline-flex h-12 items-center justify-center rounded-xl px-6 font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <span className="flex items-center gap-2 font-semibold tracking-[0.2em]">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">N</span>
          NUTRIX
        </span>
        <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          Prisijungti
        </Link>
      </header>

      <section className="grid items-center gap-10 py-8 md:grid-cols-[1.2fr_1fr] md:py-14">
        <div className="space-y-6">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-primary">Mityba · treniruotės · savijauta</p>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">Įrašyti maistą – kelios sekundės. Matyti progresą – kasdien.</h1>
          <p className="max-w-xl text-lg text-muted-foreground text-pretty">
            NUTRIX – lietuviškas mitybos, treniruočių ir atsistatymo dienoraštis su skeneriu, maisto atpažinimu iš nuotraukos ir AI treneriu.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/register" className={`${cta} bg-primary text-primary-foreground hover:bg-primary/85`}>
              Pradėti nemokamai
            </Link>
            <Link href="/login" className={`${cta} bg-card ring-1 ring-foreground/10 hover:bg-muted`}>
              Jau turiu paskyrą
            </Link>
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Smartphone className="size-4" aria-hidden />
            Veikia naršyklėje ir įsidiegia telefone kaip programėlė.
          </p>
        </div>
        <PhonePreview />
      </section>

      <section aria-labelledby="features" className="space-y-6 py-10">
        <h2 id="features" className="text-2xl font-semibold tracking-tight">
          Viskas vienoje vietoje
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="space-y-2 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
              <span className="grid size-10 place-items-center rounded-xl bg-primary/15 text-primary">
                <f.icon className="size-5" aria-hidden />
              </span>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="text-sm text-muted-foreground">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="space-y-6 py-10">
        <h2 id="how" className="text-2xl font-semibold tracking-tight">
          Kaip pradėti
        </h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-4 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">{s.n}</span>
              <span>
                <span className="block font-semibold">{s.title}</span>
                <span className="block text-sm text-muted-foreground">{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="values" className="grid gap-3 py-10 sm:grid-cols-2">
        <div className="space-y-2 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
          <ShieldCheck className="size-6 text-primary" aria-hidden />
          <h2 id="values" className="font-semibold">
            Jūsų duomenys – jūsų
          </h2>
          <p className="text-sm text-muted-foreground">Kiekvienas mato tik savo įrašus. Maisto nuotraukos nesaugomos – jos naudojamos tik atpažinimui.</p>
        </div>
        <div className="space-y-2 rounded-3xl bg-card p-5 ring-1 ring-foreground/[0.06]">
          <Trophy className="size-6 text-primary" aria-hidden />
          <h2 className="font-semibold">Motyvacija be kaltės</h2>
          <p className="text-sm text-muted-foreground">Lygiai, savaitės tikslai ir ženkleliai už nuoseklumą. Praleista diena – ne nesėkmė, o orientyrai – ne ribos.</p>
        </div>
      </section>

      <section className="space-y-4 rounded-3xl bg-primary/10 p-6 text-center ring-1 ring-primary/30 sm:p-10">
        <h2 className="text-2xl font-semibold tracking-tight">Pabandykite šiandien</h2>
        <p className="mx-auto max-w-md text-muted-foreground">Registracija užtrunka kelias minutes. Programa skirta 14 metų ir vyresniems.</p>
        <Link href="/register" className={`${cta} bg-primary text-primary-foreground hover:bg-primary/85`}>
          Sukurti paskyrą
        </Link>
      </section>

      <p className="pt-10 text-center text-xs text-muted-foreground">NUTRIX pateikia apytikslius įvertinimus ir nėra medicininė priemonė. Dėl sveikatos klausimų kreipkitės į specialistą.</p>
    </main>
  );
}
