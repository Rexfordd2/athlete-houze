"use client";

import { useState, useTransition } from "react";

type VantaConnectionView = {
  sourceApp: "vanta";
  status:
    | "disabled"
    | "not_connected"
    | "pending"
    | "connected"
    | "disconnected";
  enrollmentKind: "none" | "canary" | "production";
  externalAthleteId: string | null;
  consentedAt: string | null;
  disconnectedAt: string | null;
  reason: string;
};

const STATUS_LABEL: Record<VantaConnectionView["status"], string> = {
  disabled: "Disabled",
  not_connected: "Not connected",
  pending: "Pending mapping",
  connected: "Connected",
  disconnected: "Disconnected",
};

export function VantaConnectionCard({
  athleteId,
  canManage,
  initial,
}: {
  athleteId: string;
  canManage: boolean;
  initial: VantaConnectionView;
}) {
  const [connection, setConnection] = useState(initial);
  const [initialSnapshot, setInitialSnapshot] = useState(initial);
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (initial !== initialSnapshot) {
    setInitialSnapshot(initial);
    setConnection(initial);
  }

  function refresh() {
    startTransition(async () => {
      const res = await fetch(
        `/api/integrations/vanta/status?athleteId=${encodeURIComponent(athleteId)}`,
      );
      if (!res.ok) {
        setMessage("Could not refresh Vanta status.");
        return;
      }
      const body = (await res.json()) as { connection: VantaConnectionView };
      setConnection(body.connection);
    });
  }

  function createCode() {
    setMessage(null);
    startTransition(async () => {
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
      refresh();
    });
  }

  function disconnect() {
    setMessage(null);
    startTransition(async () => {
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
      refresh();
    });
  }

  return (
    <section
      aria-labelledby="vanta-connection-heading"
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
          {STATUS_LABEL[connection.status]}
        </span>
      </div>
      <p className="text-sm text-muted">{connection.reason}</p>
      <p className="text-xs text-muted">
        Linking a Vanta account shares consented assessment evidence only. It does
        not activate the 60-day premium Intelligence trial — that requires verified
        in-person payment, current consent, case acceptance, and operator activation.
      </p>
      {code ? (
        <p className="text-sm text-white">
          Pairing code{" "}
          <span className="font-hud tracking-[0.16em] text-gold">{code}</span>
          {expiresAt ? ` · expires ${new Date(expiresAt).toLocaleTimeString()}` : ""}
        </p>
      ) : null}
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          {connection.status !== "connected" ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={createCode}
              disabled={pending}
            >
              {pending ? "Working…" : "Create pairing code"}
            </button>
          ) : null}
          {connection.status === "connected" ||
          connection.status === "disconnected" ||
          connection.externalAthleteId ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={disconnect}
              disabled={pending || connection.status === "not_connected"}
            >
              Disconnect
            </button>
          ) : null}
        </div>
      ) : null}
      {message ? <p className="text-xs text-amber-200">{message}</p> : null}
    </section>
  );
}
