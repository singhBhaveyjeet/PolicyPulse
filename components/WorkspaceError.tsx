"use client";

import { useEffect, useState } from "react";
import { InlineSpinner } from "./Loading";

// Error boundaries also catch failed on-demand chunks (e.g. after a deployment).
export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [retrying, setRetrying] = useState(false);
  useEffect(() => { setRetrying(false); }, [error]);
  return (
    <div className="panel workspace-error" role="alert">
      <strong>This view couldn’t be opened.</strong>
      <p>Your saved policy records are not changed. Check your connection and try again.</p>
      <button type="button" className="btn primary" disabled={retrying} onClick={() => { setRetrying(true); reset(); }}>{retrying ? <><InlineSpinner /> Retrying…</> : "Try again"}</button>
    </div>
  );
}
