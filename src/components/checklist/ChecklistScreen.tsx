import Link from "next/link";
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

/** Shared server component for the Functional and GUI checklist pages. */
export default function ChecklistScreen({ params, type }: { params: Params; type: ChecklistTypeValue }) {
  return (
    <section className="max-w-5xl">
      <Suspense fallback={<p className="text-sm text-slate-400">Loading checklist…</p>}>
        <ChecklistContent params={params} type={type} />
      </Suspense>
    </section>
  );
}

async function ChecklistContent({ params, type }: { params: Params; type: ChecklistTypeValue }) {
  await connection();
  const { id, moduleId } = await params;
  const data = await getChecklistPage(id, moduleId, type);
  if (!data) notFound();
  const time = await getModuleTime(moduleId);
  const serverNow = new Date().toISOString();

  const { project, module, description, items } = data;
  const base = `/projects/${project.id}/modules/${module.id}`;

  return (
    <>
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        <Link href="/projects" className="hover:underline">
          Projects
        </Link>
        <span>/</span>
        <Link href={`/projects/${project.id}`} className="hover:underline">
          {project.name} v{project.version}
        </Link>
        <span>/</span>
        <span>{module.name}</span>
        <span>/</span>
        <span className="font-medium text-slate-900">{TYPE_LABELS[type]}</span>
      </nav>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">
          {module.name} — {TYPE_LABELS[type]} checklist
        </h1>
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
          {CHECKLIST_TYPES.map((t) => (
            <Link
              key={t}
              href={`${base}/${TYPE_SLUGS[t]}`}
              aria-current={t === type ? "page" : undefined}
              className={`rounded px-3 py-1.5 font-medium ${
                t === type ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {TYPE_LABELS[t]}
            </Link>
          ))}
        </div>
      </div>

      {time && (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5">
          <span className="text-xs font-medium tracking-wide text-slate-500 uppercase">Module timer</span>
          <TimerControls moduleId={module.id} moduleName={module.name} state={time.state} />
          <PlanVsActual time={time} serverNow={serverNow} />
        </div>
      )}

      <DescriptionEditor key={`${module.id}-${type}`} moduleId={module.id} type={type} saved={description} />
      <ChecklistView projectId={project.id} moduleId={module.id} type={type} items={items} />
    </>
  );
}
