import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div className="space-y-3">
        <p className="text-sm font-medium tracking-[0.2em] text-primary">NUTRIX</p>
        <h1 className="text-3xl font-semibold leading-tight">
          Tavo mityba. Tavo treniruotės. Tavo progresas.
        </h1>
        <p className="text-muted-foreground">
          Asmeninis mitybos, aktyvumo, treniruočių ir atsistatymo dienoraštis su AI treneriu.
        </p>
      </div>
      <div className="flex gap-3">
        <Link href="/login" className="rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground">
          Prisijungti
        </Link>
        <Link href="/register" className="rounded-xl border border-border bg-card px-5 py-3 font-medium">
          Registruotis
        </Link>
      </div>
    </main>
  );
}
