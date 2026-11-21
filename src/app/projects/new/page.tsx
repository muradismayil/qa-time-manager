import type { Metadata } from "next";
import Link from "next/link";
import ProjectForm from "@/components/projects/ProjectForm";

export const metadata: Metadata = { title: "New project · QA Time Manager" };

export default function NewProjectPage() {
  return (
    <section>
      <Link href="/projects" className="text-sm text-slate-500 hover:underline">
        ← Projects
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-semibold">Create project</h1>
      <ProjectForm mode="create" />
    </section>
  );
}
