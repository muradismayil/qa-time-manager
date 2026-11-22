import type { Metadata } from "next";
import ChecklistScreen from "@/components/checklist/ChecklistScreen";

export const metadata: Metadata = { title: "Functional checklist · QA Time Manager" };

export default function FunctionalChecklistPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/modules/[moduleId]/functional">) {
  return <ChecklistScreen params={params} searchParams={searchParams} type="FUNCTIONAL" />;
}
