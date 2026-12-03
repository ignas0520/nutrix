import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/register", "/reset-password", "/auth", "/setup", "/manifest.webmanifest", "/offline", "/api/health"];

/** Dev-only pages (the /design style guide also 404s itself in production). */
const DEV_PATHS = process.env.NODE_ENV === "production" ? [] : ["/design"];

const matches = (pathname: string, paths: readonly string[]) =>
  paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export function isPublicPath(pathname: string): boolean {
  return pathname === "/" || matches(pathname, PUBLIC_PATHS) || matches(pathname, DEV_PATHS);
}

/**
 * Refreshes the Supabase session cookie on every request and performs an
 * optimistic redirect for signed-out users. This is NOT the security
 * boundary: the Data Access Layer re-checks the user and RLS enforces access.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  if (!isSupabaseConfigured()) {
    const p = request.nextUrl.pathname;
    if (p === "/setup" || matches(p, DEV_PATHS)) return NextResponse.next();
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  const env = getPublicEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  // getClaims() verifies the JWT signature; do not run code between client
  // creation and this call (see @supabase/ssr docs).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const pathname = request.nextUrl.pathname;

  // Redirects must carry any session cookie Supabase just refreshed.
  const redirectTo = (url: URL) => {
    const res = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) res.cookies.set(c);
    return res;
  };

  if (!signedIn && pathname.startsWith("/api/") && !isPublicPath(pathname)) {
    // API clients (fetch) need a status code, not an HTML login page.
    return NextResponse.json({ error: "Prisijunkite iš naujo." }, { status: 401 });
  }
  if (!signedIn && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return redirectTo(url);
  }
  if (signedIn && SIGNED_OUT_ONLY.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return redirectTo(url);
  }
  return response;
}

/** Pages that make no sense once signed in. */
const SIGNED_OUT_ONLY = ["/", "/login", "/register"];
