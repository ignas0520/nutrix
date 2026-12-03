import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col items-center px-4 pt-safe pb-safe">
      <header className="flex w-full max-w-md items-center py-6">
        <Link href="/" aria-label="NUTRIX pradžia">
          <Logo />
        </Link>
      </header>
      <main className="flex w-full max-w-md flex-1 flex-col justify-center pb-16">{children}</main>
    </div>
  );
}
