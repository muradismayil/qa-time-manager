import type { Metadata } from "next";
import ProjectForm from "@/components/projects/ProjectForm";
import { Breadcrumb, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "New project · QA Time Manager" };

export default function NewProjectPage() {
  return (
    <section className="mx-auto max-w-5xl">
      <PageHeader
        title="Create project"
        subtitle="Name, platform, environment, deadline and time budget."
        breadcrumb={<Breadcrumb items={[{ label: "Projects", href: "/projects" }, { label: "New project" }]} />}
      />
      <ProjectForm mode="create" />
    </section>
  );
}
