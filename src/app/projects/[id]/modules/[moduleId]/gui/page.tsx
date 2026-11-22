import type { Metadata } from "next";
import ChecklistScreen from "@/components/checklist/ChecklistScreen";

export const metadata: Metadata = { title: "GUI checklist · QA Time Manager" };
// Server Actions on this page call the AI (Gemini, retry, Groq fallback:
// up to ~61 s with the timeouts in src/lib/ai/config.ts). Must be a literal.
export const maxDuration = 90;

export default function GuiChecklistPage({
  params,
  searchParams,
}: PageProps<"/projects/[id]/modules/[moduleId]/gui">) {
  return <ChecklistScreen params={params} searchParams={searchParams} type="GUI" />;
}
