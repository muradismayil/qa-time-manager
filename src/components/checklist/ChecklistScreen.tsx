import Link from "next/link";
import { ClipboardList, LayoutTemplate, Timer } from "lucide-react";
import { Breadcrumb } from "@/components/ui";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getChecklistPage, getModuleTime } from "@/lib/checklist/queries";
import TimerControls from "@/components/time/TimerControls";
import PlanVsActual from "@/components/time/PlanVsActual";
import {
  CHECKLIST_TYPES,
  TYPE_LABELS,
  TYPE_SLUGS,
  type ChecklistTypeValue,
} from "@/lib/checklist/constants";
import DescriptionEditor from "./DescriptionEditor";
import ChecklistView from "./ChecklistView";

type Params = Promise<{ id: string; moduleId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type ScreenProps = { params: Params; searchParams: SearchParams; type: ChecklistTypeValue };

/** Shared server component for the Functional and GUI checklist pages. */
export default function ChecklistScreen({ params, searchParams, type }: ScreenProps) {
  return (
    <section className="max-w-5xl">
      <Suspense fallback={<p className="text-sm text-slate-400">Loading checklist…</p>}>
        <ChecklistContent params={params} searchParams={searchParams} type={type} />
      </Suspense>
    </section>
  );
}

async function ChecklistContent({ params, searchParams, type }: ScreenProps) {
  await connection();
  const [{ id, moduleId }, query] = await Promise.all([params, searchParams]);
  // Deep link from a bug report: ?item=<id> → scroll to + highlight the item.
  const focusItemId = typeof query.item === "string" ? query.item : null;
  const data = await getChecklistPage(id, moduleId, type);
  if (!data) notFound();
  const time = await getModuleTime(moduleId);
  const serverNow = new Date().toISOString();

  const { project, module, description, items } = data;
  const base = `/projects/${project.id}/modules/${module.id}`;

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Projects", href: "/projects" },
          { label: `${project.name} v${project.version}`, href: `/projects/${project.id}` },
          { label: module.name, href: `/projects/${project.id}` },
          { label: TYPE_LABELS[type] },
        ]}
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {module.name} <span className="font-normal text-slate-400">—</span> {TYPE_LABELS[type]} checklist
        </h1>
        <div role="tablist" aria-label="Checklist type" className="inline-flex rounded-lg bg-slate-200/70 p-1 text-sm">
          {CHECKLIST_TYPES.map((t) => {
            const Icon = t === "FUNCTIONAL" ? ClipboardList : LayoutTemplate;
            return (
              <Link
                key={t}
                role="tab"
                aria-selected={t === type}
                href={`${base}/${TYPE_SLUGS[t]}`}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                  t === type ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon aria-hidden className="h-4 w-4" />
                {TYPE_LABELS[t]}
              </Link>
            );
          })}
        </div>
      </div>

      {time && (
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-card">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Timer aria-hidden className="h-4 w-4 text-slate-400" />
            Module timer
          </span>
          <TimerControls moduleId={module.id} moduleName={module.name} state={time.state} />
          <PlanVsActual time={time} serverNow={serverNow} />
        </div>
      )}

      <DescriptionEditor key={`${module.id}-${type}`} moduleId={module.id} type={type} saved={description} />
      <ChecklistView projectId={project.id} moduleId={module.id} type={type} items={items} focusItemId={focusItemId} />
    </>
  );
}
