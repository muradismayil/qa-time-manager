"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ClipboardCheck, FolderKanban, LayoutDashboard } from "lucide-react";

const navItems = [
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
];

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1 px-3">
      {navItems.map((item) => {
        const active =
          pathname !== null &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-white/10 text-white shadow-[inset_2px_0_0_0_var(--color-accent-400)]"
                : "text-slate-400 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon aria-hidden className={`h-4 w-4 ${active ? "text-accent-300" : ""}`} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

// usePathname() is runtime URL data; with Cache Components it must be
// inside <Suspense> so dynamic routes (e.g. /projects/[id]) can prerender.
function ActiveNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export default function Sidebar({ timer }: { timer?: React.ReactNode }) {
  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-slate-950 text-slate-100">
      <div className="px-5 py-5">
        <Link href="/projects" className="flex items-center gap-2.5 rounded-lg">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent-500 text-white shadow-sm">
            <ClipboardCheck aria-hidden className="h-4.5 w-4.5" />
          </span>
          <span className="text-[15px] leading-tight font-semibold tracking-tight">
            QA Time
            <br />
            <span className="text-slate-400">Manager</span>
          </span>
        </Link>
      </div>
      <p className="px-6 pt-2 pb-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">Workspace</p>
      <Suspense fallback={<NavLinks pathname={null} />}>
        <ActiveNavLinks />
      </Suspense>
      {timer}
    </aside>
  );
}
