"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const navItems = [
  { href: "/projects", label: "Projects" },
  { href: "/dashboard", label: "Dashboard" },
];

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav className="flex flex-col gap-1 px-3">
      {navItems.map((item) => {
        const active =
          pathname !== null &&
          (pathname === item.href || pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-slate-700 text-white"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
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
    <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-100">
      <div className="px-5 py-5">
        <Link href="/projects" className="text-lg font-semibold tracking-tight">
          QA Time Manager
        </Link>
      </div>
      <Suspense fallback={<NavLinks pathname={null} />}>
        <ActiveNavLinks />
      </Suspense>
      {timer}
    </aside>
  );
}
