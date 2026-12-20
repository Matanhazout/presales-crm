import Link from "next/link";
import { getSession } from "@/lib/data";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { me } = await getSession();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3">
          <Link href="/" className="text-lg font-bold text-indigo-600">
            Presales CRM
          </Link>
          <Link href="/" className="text-sm hover:text-indigo-600">לוח</Link>
          <Link href="/customers/new" className="text-sm hover:text-indigo-600">+ לקוח חדש</Link>
          <Link href="/settings" className="text-sm hover:text-indigo-600">הגדרות</Link>
          <div className="ms-auto flex items-center gap-3 text-sm text-slate-500">
            <span className="hidden sm:inline">{me?.full_name ?? me?.email}</span>
            <form action="/auth/signout" method="post">
              <button className="hover:text-red-600">יציאה</button>
            </form>
          </div>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-[1600px] flex-1 p-4">{children}</main>
    </div>
  );
}
