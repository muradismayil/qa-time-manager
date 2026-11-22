"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Modal from "@/components/Modal";
import { useToast } from "@/components/ToastProvider";
import { Trash2 } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { deleteProject } from "@/app/projects/actions";

type Props = {
  id: string;
  name: string;
  version: string;
  copiedVersions: string[];
};

export default function DeleteProjectDialog({ id, name, version, copiedVersions }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  function onConfirm() {
    startTransition(async () => {
      const res = await deleteProject(id);
      if (res.ok) {
        toast.success(`Project '${res.name}' v${res.version} deleted`);
        setOpen(false);
        router.push("/projects");
      } else {
        toast.error(res.error ?? "Could not delete the project");
      }
    });
  }

  return (
    <>
      <Button variant="dangerOutline" icon={Trash2} onClick={() => setOpen(true)}>
        Delete
      </Button>
      <Modal open={open} title="Delete project?" onClose={() => !pending && setOpen(false)}>
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            You are about to delete{" "}
            <strong>
              {name} — v{version}
            </strong>
            .
          </p>
          <p>
            All its modules, checklist items, bug reports and time tracking data will be
            permanently deleted. This cannot be undone.
          </p>
          {copiedVersions.length > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">
              {copiedVersions.length === 1 ? "Version" : "Versions"}{" "}
              {copiedVersions.map((v) => `v${v}`).join(", ")} copied from this one will be
              kept.
            </p>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className={buttonClass.secondary}
            onClick={() => setOpen(false)}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="button"
            className={buttonClass.danger}
            onClick={onConfirm}
            disabled={pending}
          >
            {pending ? "Deleting…" : "Delete project"}
          </button>
        </div>
      </Modal>
    </>
  );
}
