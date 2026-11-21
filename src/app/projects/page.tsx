import type { Metadata } from "next";

export const metadata: Metadata = { title: "Projects · QA Time Manager" };

export default function ProjectsPage() {
  return (
    <section>
      <h1 className="text-2xl font-semibold">Projects</h1>
      <p className="mt-2 text-slate-500">
        Your test projects and their versions will appear here.
      </p>
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 p-10 text-center text-sm text-slate-400">
        Placeholder — coming in Phase 2.
      </div>
    </section>
  );
}
