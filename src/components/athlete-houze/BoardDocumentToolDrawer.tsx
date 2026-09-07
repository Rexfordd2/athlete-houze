"use client";

import { useEffect, useState } from "react";
import { AthleteToolDrawer } from "@/components/athlete-houze/AthleteToolNav";
import type { WorkspaceContext } from "@/lib/athlete-houze/workspace-context-types";

/**
 * Role-aware tool drawer for the Best 25 document.
 *
 * The document GET skips workspace resolution to stay inside the Worker CPU
 * budget. Until this client fetch returns, the menu is empty — not the
 * unprojected nine-tool list, which would advertise destinations a coach
 * cannot open. An unresolved fetch is a temporary state, not authorization.
 */
export function BoardDocumentToolDrawer() {
  const [allowedToolIds, setAllowedToolIds] = useState<string[]>([]);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void fetch("/api/workspace-nav", {
      method: "GET",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as WorkspaceContext;
      })
      .then((workspace) => {
        if (cancelled) return;
        if (workspace?.allowedToolIds) {
          setAllowedToolIds(workspace.allowedToolIds);
        } else {
          setAllowedToolIds([]);
        }
        setPending(false);
      })
      .catch(() => {
        if (cancelled) return;
        setAllowedToolIds([]);
        setPending(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <AthleteToolDrawer
      allBreakpoints
      allowedToolIds={allowedToolIds}
      navPending={pending}
    />
  );
}
