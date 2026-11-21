"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { buttonClass, inputClass } from "@/components/ui";
import { formatMinutes } from "@/lib/planner/plan";

type Props = {
  open: boolean;
  moduleName: string;
  /** Elapsed minutes of the long entry. */
  minutes: number;
  /** The entry belongs to another module being auto-paused. */
  previous: boolean;
  onConfirm: (minutes: number) => void;
  onCancel: () => void;
};

/** "Forgot to stop the timer" protection for entries longer than 3 hours. */
export default function LongEntryDialog(props: Props) {
  return (
    <Modal open={props.open} title={`Did you really work ${formatMinutes(props.minutes)}?`} onClose={props.onCancel}>
      {props.open && <LongEntryForm {...props} />}
    </Modal>
  );
}

function LongEntryForm({ moduleName, minutes, previous, onConfirm, onCancel }: Props) {
  const [editing, setEditing] = useState(false);
  const [hours, setHours] = useState("");
  const [mins, setMins] = useState("");
  const [error, setError] = useState<string>();

  function saveReal() {
    const h = hours.trim() === "" ? 0 : Number(hours);
    const m = mins.trim() === "" ? 0 : Number(mins);
    if (!Number.isInteger(h) || h < 0 || !Number.isInteger(m) || m < 0 || m > 59)
      return setError("Enter whole hours and minutes (0–59)");
    const total = h * 60 + m;
    if (total < 1) return setError("Duration must be at least 1 minute");
    if (total > minutes) return setError(`Duration cannot be more than ${formatMinutes(minutes)}`);
    onConfirm(total);
  }

  return (
    <div className="space-y-4 text-sm text-slate-700">
      <p>
        The timer for <strong>{moduleName}</strong> has been running for{" "}
        <strong>{formatMinutes(minutes)}</strong>
        {previous ? " and will be paused because you start another module." : "."} Maybe you forgot
        to stop it?
      </p>
      {editing ? (
        <div>
          <span className="mb-1 block font-medium">Real duration</span>
          <div className="flex items-center gap-2">
            <input aria-label="Hours" inputMode="numeric" className={`${inputClass} w-20`} value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" autoFocus />
            <span>h</span>
            <input aria-label="Minutes" inputMode="numeric" className={`${inputClass} w-20`} value={mins} onChange={(e) => setMins(e.target.value)} placeholder="0" />
            <span>min</span>
          </div>
          {error && <p className="mt-1 text-red-600">{error}</p>}
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={buttonClass.secondary} onClick={onCancel}>
          Cancel
        </button>
        {editing ? (
          <button type="button" className={buttonClass.primary} onClick={saveReal}>
            Save real duration
          </button>
        ) : (
          <>
            <button type="button" className={buttonClass.secondary} onClick={() => setEditing(true)}>
              No, enter the real duration
            </button>
            <button type="button" className={buttonClass.primary} onClick={() => onConfirm(minutes)}>
              Yes, keep {formatMinutes(minutes)}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
