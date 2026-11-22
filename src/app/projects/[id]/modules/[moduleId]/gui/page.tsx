import type { Metadata } from "next";
import ChecklistScreen from "@/components/checklist/ChecklistScreen";

export const metadata: Metadata = { title: "GUI checklist · QA Time Manager" };

export default function GuiChecklistPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/modules/[moduleId]/gui">) {
  return <ChecklistScreen params={params} searchParams={searchParams} type="GUI" />;
}
