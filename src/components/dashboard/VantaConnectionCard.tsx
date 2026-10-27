"use client";

import { useEffect, useState, useTransition } from "react";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";
import type { VantaConnectionView } from "@/lib/intelligence-spine/vanta-connect";

const STATUS_LABEL: Record<VantaConnectionView["status"], string> = {
  not_connected: "Not paired",
  connected: "Paired",
  disconnected: "Disconnected",
  conflict: "Needs review",
};

export function VantaConnectionCard({
  athleteId,
  canManage,
}: {
  athleteId: string;
  canManage: boolean;
}) {
  const [connection, setConnection] = useState<VantaConnectionView | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  async function loadStatus(): Promise<VantaConnectionView | null> {
    const res = await fetch(
      `/api/integrations/vanta/status?athleteId=${encodeURIComponent(athleteId)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    return ((await res.json()) as { connection: VantaConnectionView }).connection;
  }

  useEffect(() => {
    let cancelled = false;
    loadStatus()
      .then((view) => {
        if (cancelled) return;
        if (view) setConnection(view);
        else setMessage("Could not load Vanta status.");
      })
      .catch(() => {
        if (!cancelled) setMessage("Could not load Vanta status.");
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the athlete changes
  }, [athleteId]);

  function guarded(failure: string, work: () => Promise<void>) {
    setMessage(null);
    startTransition(async () => {
      try {
        await work();
      } catch {
        setMessage(failure);
      }
    });
  }

  function createCode() {
    guarded("Could not create a pairing code.", async () => {
      const res = await fetch("/api/integrations/vanta/connect-intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      if (!res.ok) {
        setMessage("Could not create a pairing code.");
        return;
      }
      const body = (await res.json()) as { code: string; expiresAt: string };
      setCode(body.code);
      setExpiresAt(body.expiresAt);
    });
  }

  function refresh() {
    guarded("Could not refresh Vanta status.", async () => {
      const view = await loadStatus();
      if (!view) {
        setMessage("Could not refresh Vanta status.");
        return;
      }
      setConnection(view);
      if (view.status === "connected") setCode(null);
    });
  }

  function disconnect() {
    guarded("Could not disconnect Vanta.", async () => {
      const res = await fetch("/api/integrations/vanta/disconnect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      if (!res.ok) {
        setMessage("Could not disconnect Vanta.");
        return;
      }
      setCode(null);
      const view = await loadStatus();
      if (view) setConnection(view);
    });
  }

  const status = connection?.status ?? null;

  return (
    <section
      aria-labelledby="vanta-connection-heading"
      data-vanta-connection={status ?? "loading"}
      className="glass-hud space-y-3 rounded-sm border border-white/10 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="vanta-connection-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          Vanta
        </h2>
        <span className="rounded-sm border border-white/15 px-2 py-0.5 font-hud text-[10px] uppercase tracking-[0.12em] text-muted">
          {status ? STATUS_LABEL[status] : "Loading"}
        </span>
      </div>
      <p className="text-sm text-muted">
        {status === "connected"
          ? "Paired. Vanta movement assessments for this athlete arrive here as performance evidence. Only production deliveries mark Vanta Connected in the Graph."
          : status === "conflict"
            ? "This Vanta account is linked to a different athlete. Disconnect it there before pairing here."
            : "Pair a Vanta account to receive its movement assessments. Nothing is shared until the athlete confirms in Vanta."}
      </p>
      {connection ? (
        <p className="text-xs text-muted">
          {connection.linkedReportCount} linked assessment
          {connection.linkedReportCount === 1 ? "" : "s"}
          {connection.lastSyncAt ? (
            <>
              {" · last sync "}
              <HydratedTimestamp instant={connection.lastSyncAt} style="dateTime" />
            </>
          ) : (
            " · no assessments received yet"
          )}
        </p>
      ) : null}
      {code ? (
        <p className="text-sm text-white">
          Pairing code{" "}
          <span className="font-hud tracking-[0.16em] text-gold" data-testid="vanta-pairing-code">
            {code}
          </span>
          {expiresAt ? (
            <>
              {" · expires "}
              <HydratedTimestamp instant={expiresAt} style="time" />
            </>
          ) : null}
          . Enter it in
          Vanta and confirm sharing there.
        </p>
      ) : null}
      {canManage && connection ? (
        <div className="flex flex-wrap gap-2">
          {status !== "connected" ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={createCode}
              disabled={pending}
            >
              {pending ? "Working…" : "Create Vanta pairing code"}
            </button>
          ) : null}
          {code ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={refresh}
              disabled={pending}
            >
              Check Vanta status
            </button>
          ) : null}
          {status === "connected" ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={disconnect}
              disabled={pending}
            >
              Disconnect Vanta
            </button>
          ) : null}
        </div>
      ) : null}
      {message ? <p className="text-xs text-amber-200">{message}</p> : null}
    </section>
  );
}
