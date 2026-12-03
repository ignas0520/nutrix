import { isSupabaseConfigured } from "@/lib/env";

export const metadata = { title: "Konfigūracija" };

/** Shown by the proxy when Supabase env vars are missing. No fake success. */
export default function SetupPage() {
  const ok = isSupabaseConfigured();
  return (
    <main className="mx-auto w-full max-w-xl flex-1 space-y-6 px-6 py-16">
      <h1 className="text-2xl font-semibold">NUTRIX konfigūracija</h1>
      {ok ? (
        <p className="rounded-xl border border-border bg-card p-4">Supabase sukonfigūruotas.</p>
      ) : (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <p className="text-warning">Supabase dar nesukonfigūruotas, todėl programa negali veikti.</p>
          <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
            <li>Nukopijuokite <code className="text-foreground">.env.example</code> į <code className="text-foreground">.env.local</code>.</li>
            <li>Įrašykite <code className="text-foreground">NEXT_PUBLIC_SUPABASE_URL</code> ir <code className="text-foreground">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.</li>
            <li>Pritaikykite migracijas: <code className="text-foreground">npx supabase db push</code>.</li>
            <li>Perkraukite dev serverį.</li>
          </ol>
        </div>
      )}
    </main>
  );
}
