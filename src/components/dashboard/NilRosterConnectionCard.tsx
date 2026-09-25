"use client";

import { useState, useTransition } from "react";
import {
  NO_AUTOMATIC_SYNC_COPY,
  buildExternalProductCards,
  type ExternalProductStatus,
} from "@/lib/integrations/external-product-status";
import type { IntegrationInventoryItem } from "@/lib/integrations/inventory";

type NilRosterConnectionView = {
  sourceApp: "nil_roster";
  status:
    | "disabled"
    | "not_connected"
    | "pending"
    | "connected"
    | "disconnected";
  enrollmentKind: "none" | "canary" | "production";
  externalAthleteId: string | null;
  consentedAt: string | null;
  backfillConsentedAt: string | null;
  lastSyncAt: string | null;
  disconnectedAt: string | null;
  linkedReportCount: number;
  productionReportCount: number;
  canaryReportCount: number;
  reason: string;
};

/** Pairing detail. The headline status is the three-state label below. */
const STATUS_LABEL: Record<NilRosterConnectionView["status"], string> = {
  disabled: "Disabled",
  not_connected: "Not connected",
  pending: "Pending mapping",
  connected: "Connected",
  disconnected: "Disconnected",
};

export function NilRosterConnectionCard({
  athleteId,
  canManage,
  initial,
  inventoryItem = null,
}: {
  athleteId: string;
  canManage: boolean;
  initial: NilRosterConnectionView;
  /**
   * This athlete's NIL Roster inventory row, built server-side from
   * `buildSourceConnectivity`. Connected is shown only when it says so.
   */
  inventoryItem?: IntegrationInventoryItem | null;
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
        `/api/integrations/nil-roster/status?athleteId=${encodeURIComponent(athleteId)}`,
      );
      if (!res.ok) {
        setMessage("Could not refresh NIL Roster status.");
        return;
      }
      const body = (await res.json()) as { connection: NilRosterConnectionView };
      setConnection(body.connection);
    });
  }

  function createCode() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/integrations/nil-roster/connect-intent", {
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
      const res = await fetch("/api/integrations/nil-roster/disconnect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      if (!res.ok) {
        setMessage("Could not disconnect NIL Roster.");
        return;
      }
      setCode(null);
      refresh();
    });
  }

  const productCard = inventoryItem
    ? (buildExternalProductCards([inventoryItem])[0] ?? null)
    : null;
  /*
   * Connected needs both the server connectivity verdict and a pairing that is
   * still connected after any refresh here. A refresh can only downgrade.
   */
  const headlineStatus: ExternalProductStatus =
    productCard?.status === "Connected" && connection.status === "connected"
      ? "Connected"
      : "Not connected";

  return (
    <section
      aria-labelledby="nil-roster-connection-heading"
      data-external-product="nil_roster"
      data-external-status={headlineStatus}
      className="glass-hud space-y-3 rounded-sm border border-white/10 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="nil-roster-connection-heading"
          className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
        >
          NIL Roster
        </h2>
        <span className="rounded-sm border border-white/15 px-2 py-0.5 font-hud text-[10px] uppercase tracking-[0.12em] text-muted">
          {headlineStatus}
        </span>
      </div>
      {productCard ? (
        <dl className="space-y-2 text-xs">
          <div>
            <dt className="text-white">What this tool does</dt>
            <dd className="text-muted">{productCard.whatItDoes}</dd>
          </div>
          <div>
            <dt className="text-white">When Athlete Houze may ask you to use it</dt>
            <dd className="text-muted">{productCard.whenAsked}</dd>
          </div>
        </dl>
      ) : null}
      {headlineStatus !== "Connected" ? (
        <p className="text-xs text-white/70">{NO_AUTOMATIC_SYNC_COPY}</p>
      ) : null}
      <p className="text-xs text-muted">Pairing: {STATUS_LABEL[connection.status]}</p>
      <p className="text-sm text-muted">{connection.reason}</p>
      <p className="text-xs text-muted">
        {connection.productionReportCount} production opportunity update
        {connection.productionReportCount === 1 ? "" : "s"}
        {connection.canaryReportCount
          ? ` · ${connection.canaryReportCount} canary (not Connected)`
          : ""}
        {connection.lastSyncAt
          ? ` · last sync ${new Date(connection.lastSyncAt).toLocaleString()}`
          : " · no successful production sync yet"}
      </p>
      <p className="text-xs text-muted">
        Private deal amounts, contracts, and business contacts stay out of public
        Passports and college drafts. NIL activity is not athletic merit and is not
        guaranteed earnings.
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
