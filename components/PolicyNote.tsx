"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Policy } from "@/lib/types";
import { InlineSpinner } from "./Loading";

type Props = {
  policy: Policy;
  onSaveAction: (id: string, note: string) => Promise<void>;
};

/** Owns the draft so changing policies cannot cancel or discard another note. */
export default function PolicyNote({ policy, onSaveAction }: Props) {
  const [draft, setDraft] = useState(policy.note);
  const [state, setState] = useState<"idle" | "pending" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const draftRef = useRef(policy.note);
  const persistedRef = useRef(policy.note);
  const mounted = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(onSaveAction);
  saveRef.current = onSaveAction;

  const save = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const note = draftRef.current;
    const operation = queue.current.then(async () => {
      if (note === persistedRef.current) return;
      if (mounted.current) { setState("saving"); setError(""); }
      try {
        await saveRef.current(policy.id, note);
        persistedRef.current = note;
        if (mounted.current && draftRef.current === note) setState("saved");
      } catch (cause) {
        if (mounted.current) { setState("error"); setError(cause instanceof Error ? cause.message : "Could not save this note. Please retry."); }
      }
    });
    queue.current = operation;
    return operation;
  }, [policy.id]);

  useEffect(() => {
    // Edits from the policy form refresh an idle note, but never overwrite a
    // locally typed draft that is pending or still being saved.
    if (draftRef.current === persistedRef.current && policy.note !== persistedRef.current) {
      draftRef.current = policy.note;
      persistedRef.current = policy.note;
      setDraft(policy.note);
      setState("idle");
    }
  }, [policy.note]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
      // Flush after any in-flight save: a quick close after typing must retain
      // the newest draft, even when the previous write is still in progress.
      void save();
    };
  }, [save]);

  return (
    <label className="field-label">Notes
      <textarea aria-label="Notes" rows={3} value={draft} placeholder="e.g. Asked to call back after Diwali" onChange={(event) => {
        const value = event.target.value;
        draftRef.current = value;
        setDraft(value);
        setState("pending");
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => { void save(); }, 350);
      }} onBlur={() => { void save(); }} />
      {(state === "pending" || state === "saving") && <small className="note-saving" role="status"><InlineSpinner /> Saving note…</small>}
      {state === "saved" && <small className="note-saving" role="status">Note saved</small>}
      {state === "error" && <span className="field-error" role="alert">{error} <button type="button" className="text-action" onClick={() => { void save(); }}>Retry note save</button></span>}
    </label>
  );
}
