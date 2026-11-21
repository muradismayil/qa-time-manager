"use client";

import { useRouter } from "next/navigation";
import { inputClass } from "@/components/ui";
import type { DashboardProjectOption } from "@/lib/dashboard/queries";

export default function ProjectSelect({ options, value }: { options: DashboardProjectOption[]; value: string }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm text-slate-600">
      Project
      <select
        className={`${inputClass} w-auto min-w-56`}
        value={value}
        onChange={(e) => router.push(`/dashboard?project=${e.target.value}`)}
      >
        {options.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} — v{p.version}
          </option>
        ))}
      </select>
    </label>
  );
}
