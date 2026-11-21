import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard · QA Time Manager" };

export default function DashboardPage() {
  return (
    <section>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="mt-2 text-slate-500">
        Bug statistics, pass/fail ratio and time metrics will appear here.
      </p>
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Placeholder — coming in Phase 7.
      </div>
    </section>
  );
}
